-- account_access_type(_user_id uuid) security_definer=yes
CREATE OR REPLACE FUNCTION public.account_access_type(_user_id uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ SELECT CASE WHEN EXISTS(SELECT 1 FROM profiles WHERE id=_user_id AND status='active') THEN CASE WHEN EXISTS(SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=_user_id AND r.key='super_admin') THEN 'super_admin' WHEN EXISTS(SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=_user_id AND r.key NOT IN('super_admin','mentor','student')) THEN 'staff' WHEN EXISTS(SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=_user_id AND r.key='mentor') THEN 'mentor' WHEN EXISTS(SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=_user_id AND r.key='student') THEN 'student' ELSE 'none' END ELSE 'none' END WHERE _user_id=auth.uid() OR auth.role()='service_role' $function$;

-- admin_dashboard_stats(_start timestamp with time zone, _end timestamp with time zone) security_definer=yes
CREATE OR REPLACE FUNCTION public.admin_dashboard_stats(_start timestamp with time zone, _end timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE uid uuid := auth.uid(); res jsonb := '{}'::jsonb;
  s_view boolean; e_view boolean; p_view boolean; c_view boolean; m_view boolean;
BEGIN
  IF uid IS NULL OR NOT has_permission(uid, 'dashboard.view') THEN RAISE EXCEPTION 'Not allowed'; END IF;
  IF _end <= _start OR _end - _start > interval '400 days' THEN RAISE EXCEPTION 'Invalid date range'; END IF;
  s_view := has_permission(uid,'students.view'); e_view := has_permission(uid,'enrollments.view');
  p_view := has_permission(uid,'payments.view'); c_view := has_permission(uid,'courses.view');
  m_view := has_permission(uid,'memberships.manage');
  IF s_view THEN
    WITH st AS (SELECT p.id, p.created_at, has_active_enrollment(p.id) AS enrolled FROM profiles p WHERE is_student_only(p.id))
    SELECT res || jsonb_build_object(
      'registered', count(*), 'enrolled', count(*) FILTER (WHERE enrolled), 'notEnrolled', count(*) FILTER (WHERE NOT enrolled),
      'newRegistrations', count(*) FILTER (WHERE created_at >= _start AND created_at < _end)) INTO res FROM st;
  END IF;
  IF c_view THEN
    SELECT res || jsonb_build_object('activeCourses', count(*) FILTER (WHERE status='published'), 'totalCourses', count(*)) INTO res FROM courses;
  END IF;
  IF e_view THEN
    SELECT res || jsonb_build_object('newEnrollments', count(*), 'enrollmentSeries', coalesce((
      SELECT jsonb_agg(jsonb_build_object('day', d, 'count', n) ORDER BY d) FROM (
        SELECT to_char(created_at AT TIME ZONE 'Asia/Dhaka','YYYY-MM-DD') d, count(*) n FROM enrollments
        WHERE created_at >= _start AND created_at < _end GROUP BY 1) x), '[]'::jsonb))
    INTO res FROM enrollments WHERE created_at >= _start AND created_at < _end;
  END IF;
  IF p_view THEN
    SELECT res || jsonb_build_object(
      'orders', (SELECT count(*) FROM orders WHERE created_at >= _start AND created_at < _end),
      'revenue', (SELECT coalesce(sum(amount),0) FROM orders WHERE status='paid' AND order_gateway_verified(id) AND paid_at >= _start AND paid_at < _end),
      'refunded', (SELECT coalesce(sum(amount),0) FROM orders WHERE status='refunded' AND order_gateway_verified(id) AND refunded_at >= _start AND refunded_at < _end),
      'pendingPayments', (SELECT count(*) FROM orders WHERE status='pending' AND created_at >= _start AND created_at < _end),
      'pendingAmount', (SELECT coalesce(sum(amount),0) FROM orders WHERE status='pending' AND created_at >= _start AND created_at < _end),
      'revenueSeries', coalesce((SELECT jsonb_agg(jsonb_build_object('day', d, 'count', n) ORDER BY d) FROM (
        SELECT to_char(paid_at AT TIME ZONE 'Asia/Dhaka','YYYY-MM-DD') d, sum(amount) n FROM orders
        WHERE status='paid' AND order_gateway_verified(id) AND paid_at >= _start AND paid_at < _end GROUP BY 1) x), '[]'::jsonb)) INTO res;
  END IF;
  IF m_view THEN
    SELECT res || jsonb_build_object('activeMemberships', count(*) FILTER (WHERE status='active' AND expires_at > now()),
      'expiringMemberships', count(*) FILTER (WHERE status='active' AND expires_at > now() AND expires_at <= now() + interval '7 days'))
    INTO res FROM memberships;
  END IF;
  RETURN res;
END $function$;

-- admin_students(_search text, _segment text, _limit integer, _offset integer) security_definer=yes
CREATE OR REPLACE FUNCTION public.admin_students(_search text, _segment text, _limit integer, _offset integer)
 RETURNS TABLE(id uuid, full_name text, email text, phone text, status text, created_at timestamp with time zone, active_courses bigint, enrolled boolean, total_count bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT has_permission(auth.uid(), 'students.view') THEN RAISE EXCEPTION 'Not allowed'; END IF;
  IF _segment NOT IN ('all','enrolled','not_enrolled','suspended') THEN RAISE EXCEPTION 'Invalid filter'; END IF;
  RETURN QUERY
  WITH st AS (
    SELECT p.id, p.full_name, p.email, p.phone, p.status, p.created_at,
      (SELECT count(*) FROM enrollments e WHERE e.user_id = p.id AND e.status='active' AND (e.expires_at IS NULL OR e.expires_at > now())) AS ac
    FROM profiles p
    WHERE is_student_only(p.id)
      AND (coalesce(_search,'') = '' OR p.full_name ILIKE '%'||_search||'%' OR p.email ILIKE '%'||_search||'%' OR p.phone ILIKE '%'||_search||'%')
  ), f AS (
    SELECT * FROM st WHERE _segment = 'all' OR (_segment='enrolled' AND ac > 0) OR (_segment='not_enrolled' AND ac = 0) OR (_segment='suspended' AND st.status <> 'active')
  )
  SELECT f.id, f.full_name, f.email, f.phone, f.status, f.created_at, f.ac, f.ac > 0, count(*) OVER ()
  FROM f ORDER BY f.created_at DESC LIMIT least(greatest(_limit,1),100) OFFSET greatest(_offset,0);
END $function$;

-- approve_mentor_earnings(_mentor uuid, _actor uuid) security_definer=no
CREATE OR REPLACE FUNCTION public.approve_mentor_earnings(_mentor uuid, _actor uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$ DECLARE n integer; BEGIN IF auth.role()<>'service_role' OR NOT has_permission(_actor,'mentors.compensation.manage') THEN RAISE EXCEPTION 'Not allowed'; END IF; PERFORM pg_advisory_xact_lock(hashtextextended(_mentor::text,101)); UPDATE mentor_earnings SET approved_at=now(),approved_by=_actor WHERE mentor_id=_mentor AND approved_at IS NULL AND eligible_at<=now(); GET DIAGNOSTICS n=ROW_COUNT; INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,details) VALUES(_actor,'earnings.approve','mentor',_mentor::text,jsonb_build_object('entries',n)); RETURN n; END $function$;

-- arm_course_publication() security_definer=yes
CREATE OR REPLACE FUNCTION public.arm_course_publication()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE job bigint; BEGIN
 PERFORM pg_advisory_xact_lock(781241);
 SELECT jobid INTO job FROM cron.job WHERE jobname='hatmee-publish-courses';
 IF EXISTS(SELECT 1 FROM public.courses WHERE status='scheduled') THEN
  IF job IS NULL THEN PERFORM cron.schedule('hatmee-publish-courses','* * * * *','SELECT public.publish_due_courses()'); END IF;
 ELSIF job IS NOT NULL THEN PERFORM cron.unschedule(job); END IF;
 RETURN NULL;
END $function$;

-- audit_row_change() security_definer=yes
CREATE OR REPLACE FUNCTION public.audit_row_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare rid text;
begin
  rid := coalesce((case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end)->>'id', '');
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), lower(tg_op), tg_table_name, rid,
    case when tg_op = 'UPDATE' then jsonb_build_object('status', to_jsonb(new)->>'status') else '{}'::jsonb end);
  return null;
end; $function$;

-- bump_course_public_revision() security_definer=yes
CREATE OR REPLACE FUNCTION public.bump_course_public_revision()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ BEGIN UPDATE public.course_public_revision SET version=version+1,updated_at=now() WHERE id=1; RETURN NULL; END $function$;

-- can_teach(_user_id uuid, _course_id uuid, _permission text) security_definer=yes
CREATE OR REPLACE FUNCTION public.can_teach(_user_id uuid, _course_id uuid, _permission text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ SELECT _user_id=auth.uid() AND has_permission(_user_id,_permission) AND (account_access_type(_user_id) IN('staff','super_admin') OR (account_access_type(_user_id)='mentor' AND EXISTS(SELECT 1 FROM course_mentors cm JOIN mentors m ON m.id=cm.mentor_id WHERE cm.course_id=_course_id AND m.user_id=_user_id))) $function$;

-- capture_page_version() security_definer=yes
CREATE OR REPLACE FUNCTION public.capture_page_version()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE n integer;
BEGIN
 IF TG_OP='UPDATE' AND (to_jsonb(NEW)-'updated_at') IS NOT DISTINCT FROM (to_jsonb(OLD)-'updated_at') THEN RETURN NEW; END IF;
 SELECT coalesce(max(version),0)+1 INTO n FROM public.page_versions WHERE page_id=NEW.id;
 INSERT INTO public.page_versions(page_id,version,snapshot,changed_by) VALUES(NEW.id,n,to_jsonb(NEW),auth.uid());
 RETURN NEW;
END $function$;

-- change_account_role(_user_id uuid, _role_key text, _grant boolean, _actor_id uuid) security_definer=yes
CREATE OR REPLACE FUNCTION public.change_account_role(_user_id uuid, _role_key text, _grant boolean, _actor_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE rid uuid; BEGIN IF auth.role()<>'service_role' OR NOT has_permission(_actor_id,'staff.permissions.manage') THEN RAISE EXCEPTION 'Not allowed'; END IF; PERFORM pg_advisory_xact_lock(882101); PERFORM 1 FROM profiles WHERE id=_user_id FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Account not found'; END IF; SELECT id INTO rid FROM roles WHERE key=_role_key; IF rid IS NULL THEN RAISE EXCEPTION 'Unknown role'; END IF; IF (_role_key='super_admin' OR EXISTS(SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=_user_id AND r.key='super_admin')) AND NOT has_role(_actor_id,'super_admin') THEN RAISE EXCEPTION 'Only Super Admin can change Super Admin access'; END IF; IF _grant THEN IF _role_key IN('super_admin','mentor','student') THEN DELETE FROM user_roles WHERE user_id=_user_id AND role_id<>rid; ELSE DELETE FROM user_roles WHERE user_id=_user_id AND role_id IN(SELECT id FROM roles WHERE key IN('student','mentor','super_admin')); END IF; INSERT INTO user_roles(user_id,role_id,assigned_by) VALUES(_user_id,rid,_actor_id) ON CONFLICT(user_id,role_id) DO NOTHING; ELSE DELETE FROM user_roles WHERE user_id=_user_id AND role_id=rid; END IF; IF NOT EXISTS(SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id JOIN profiles p ON p.id=ur.user_id WHERE r.key='super_admin' AND p.status='active') THEN RAISE EXCEPTION 'Cannot remove the last active Super Admin'; END IF; IF _user_id=_actor_id AND NOT has_role(_actor_id,'super_admin') THEN RAISE EXCEPTION 'Cannot change your own Super Admin access'; END IF; INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,details) VALUES(_actor_id,'role.change','user',_user_id::text,jsonb_build_object('role',_role_key,'grant',_grant)); RETURN jsonb_build_object('id',_user_id,'roles',(SELECT coalesce(jsonb_agg(r.key),'[]') FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=_user_id)); END $function$;

-- change_account_role(_user_id uuid, _role_key text, _grant boolean) security_definer=yes
CREATE OR REPLACE FUNCTION public.change_account_role(_user_id uuid, _role_key text, _grant boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE rid uuid; kind text; BEGIN IF NOT has_permission(auth.uid(),'staff.permissions.manage') THEN RAISE EXCEPTION 'Not allowed'; END IF; PERFORM pg_advisory_xact_lock(882101); PERFORM 1 FROM profiles WHERE id=_user_id FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Account not found'; END IF; SELECT id INTO rid FROM roles WHERE key=_role_key; IF rid IS NULL THEN RAISE EXCEPTION 'Unknown role'; END IF; IF (_role_key='super_admin' OR EXISTS(SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=_user_id AND r.key='super_admin')) AND NOT has_role(auth.uid(),'super_admin') THEN RAISE EXCEPTION 'Only Super Admin can change Super Admin access'; END IF; IF _grant THEN IF _role_key IN('super_admin','mentor','student') THEN DELETE FROM user_roles WHERE user_id=_user_id AND role_id<>rid; ELSE DELETE FROM user_roles WHERE user_id=_user_id AND role_id IN(SELECT id FROM roles WHERE key IN('student','mentor','super_admin')); END IF; INSERT INTO user_roles(user_id,role_id,assigned_by) VALUES(_user_id,rid,auth.uid()) ON CONFLICT(user_id,role_id) DO NOTHING; ELSE DELETE FROM user_roles WHERE user_id=_user_id AND role_id=rid; END IF; IF NOT EXISTS(SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE r.key='super_admin') THEN RAISE EXCEPTION 'Cannot remove the last Super Admin'; END IF; IF _user_id=auth.uid() AND NOT has_role(auth.uid(),'super_admin') THEN RAISE EXCEPTION 'Cannot change your own Super Admin access'; END IF; INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,details) VALUES(auth.uid(),'role.change','user',_user_id::text,jsonb_build_object('role',_role_key,'grant',_grant)); RETURN jsonb_build_object('id',_user_id,'roles',(SELECT coalesce(jsonb_agg(r.key),'[]') FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=_user_id)); END $function$;

-- complete_confirmed_refund(_request uuid, _reference text, _note text, _actor uuid) security_definer=no
CREATE OR REPLACE FUNCTION public.complete_confirmed_refund(_request uuid, _reference text, _note text, _actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$ DECLARE r refund_requests; o orders; BEGIN IF auth.role()<>'service_role' OR NOT has_permission(_actor,'payments.refund') OR nullif(trim(_reference),'') IS NULL THEN RAISE EXCEPTION 'Not allowed'; END IF; SELECT * INTO r FROM refund_requests WHERE id=_request FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Refund not found'; END IF; IF r.status='refunded' THEN RETURN to_jsonb(r); END IF; SELECT * INTO o FROM orders WHERE id=r.order_id FOR UPDATE; IF r.status<>'pending' OR o.status<>'paid' THEN RAISE EXCEPTION 'Refund already handled'; END IF; UPDATE refund_requests SET status='refunded',staff_note=_note,refund_trx_id=_reference,reviewed_by=_actor,reviewed_at=now() WHERE id=r.id RETURNING * INTO r; UPDATE orders SET status='refunded',refunded_at=now() WHERE id=o.id; IF o.plan_id IS NOT NULL THEN UPDATE memberships SET status='cancelled',note='Refunded' WHERE user_id=o.user_id AND plan_id=o.plan_id; ELSE UPDATE enrollments SET status='revoked',note='Refunded' WHERE user_id=o.user_id AND course_id=o.course_id; END IF; INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,details) VALUES(_actor,'payment.refund','order',o.id::text,jsonb_build_object('refund_ref',_reference,'amount',o.amount)); RETURN to_jsonb(r); END $function$;

-- course_outline(_course_id uuid) security_definer=yes
CREATE OR REPLACE FUNCTION public.course_outline(_course_id uuid)
 RETURNS TABLE(section_id uuid, section_title text, section_order integer, lesson_id uuid, lesson_title text, lesson_type text, duration_minutes integer, is_preview boolean, lesson_order integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT s.id, s.title, s.sort_order, l.id, l.title, l.lesson_type, l.duration_minutes, l.is_preview, l.sort_order
  FROM public.lessons l
  JOIN public.courses c ON c.id = l.course_id AND c.status = 'published'
  LEFT JOIN public.course_sections s ON s.id = l.section_id
  WHERE l.course_id = _course_id AND l.is_published
  ORDER BY coalesce(s.sort_order, -1), l.sort_order, l.created_at
$function$;

-- create_mentor_settlement(_mentor uuid, _start date, _end date, _amount numeric, _basis text, _note text, _actor uuid, _course uuid) security_definer=no
CREATE OR REPLACE FUNCTION public.create_mentor_settlement(_mentor uuid, _start date, _end date, _amount numeric, _basis text, _note text, _actor uuid, _course uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$ DECLARE saved mentor_payouts; BEGIN IF auth.role()<>'service_role' OR NOT has_permission(_actor,'mentors.compensation.manage') THEN RAISE EXCEPTION 'Not allowed'; END IF; INSERT INTO mentor_payouts(mentor_id,course_id,period_start,period_end,amount,basis,note,created_by,ledger_backed) VALUES(_mentor,_course,_start,_end,_amount,_basis,_note,_actor,true) RETURNING * INTO saved; RETURN to_jsonb(saved); END $function$;

-- duplicate_course_builder(_id uuid) security_definer=no
CREATE OR REPLACE FUNCTION public.duplicate_course_builder(_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE source public.courses; target public.courses; s public.course_sections; l public.lessons; newsec uuid; newlesson uuid; oldlesson uuid;
BEGIN
 IF NOT public.has_permission(auth.uid(),'courses.update') OR NOT public.has_permission(auth.uid(),'courses.view') THEN RAISE EXCEPTION 'Course permissions required'; END IF;
 SELECT * INTO source FROM public.courses WHERE id=_id FOR SHARE; IF NOT FOUND THEN RAISE EXCEPTION 'Course not found'; END IF;
 target=jsonb_populate_record(NULL::public.courses,to_jsonb(source)||jsonb_build_object('id',gen_random_uuid(),'title',left(source.title,185)||' (copy)','slug',left(source.slug,100)||'-copy-'||substr(gen_random_uuid()::text,1,8),'status','draft','published_at',NULL,'scheduled_at',NULL,'created_at',now(),'updated_at',now(),'is_featured',false));
 INSERT INTO public.courses SELECT (target).*;
 INSERT INTO public.course_mentors SELECT target.id,mentor_id FROM public.course_mentors WHERE course_id=source.id;
 FOR s IN SELECT * FROM public.course_sections WHERE course_id=source.id LOOP
  newsec=gen_random_uuid(); INSERT INTO public.course_sections(id,course_id,title,sort_order) VALUES(newsec,target.id,s.title,s.sort_order);
  FOR l IN SELECT * FROM public.lessons WHERE section_id=s.id AND course_id=source.id LOOP
   oldlesson=l.id; newlesson=gen_random_uuid(); l.id=newlesson; l.course_id=target.id; l.section_id=newsec; l.created_at=now(); l.updated_at=now(); INSERT INTO public.lessons SELECT (l).*;
   INSERT INTO public.quiz_questions(id,lesson_id,question,options,correct_index,sort_order) SELECT gen_random_uuid(),newlesson,question,options,correct_index,sort_order FROM public.quiz_questions WHERE lesson_id=oldlesson;
  END LOOP;
 END LOOP;
 FOR l IN SELECT * FROM public.lessons WHERE course_id=source.id AND section_id IS NULL LOOP
  oldlesson=l.id; newlesson=gen_random_uuid();
  l.id=newlesson; l.course_id=target.id; l.created_at=now(); l.updated_at=now(); INSERT INTO public.lessons SELECT (l).*;
  INSERT INTO public.quiz_questions(id,lesson_id,question,options,correct_index,sort_order) SELECT gen_random_uuid(),newlesson,question,options,correct_index,sort_order FROM public.quiz_questions WHERE lesson_id=oldlesson;
 END LOOP;
 RETURN to_jsonb(target);
END $function$;

-- finalize_payment(_attempt_id uuid, _trx_id text, _amount numeric, _raw jsonb) security_definer=yes
CREATE OR REPLACE FUNCTION public.finalize_payment(_attempt_id uuid, _trx_id text, _amount numeric, _raw jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE a payment_attempts; o orders; days int; exp timestamptz; per text;
BEGIN
  SELECT * INTO a FROM payment_attempts WHERE id = _attempt_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'attempt not found'; END IF;
  SELECT * INTO o FROM orders WHERE id = a.order_id FOR UPDATE;
  IF a.status = 'success' THEN RETURN 'already_paid'; END IF;
  IF o.status IN ('refunded','cancelled') THEN RETURN 'already_finalized'; END IF; IF nullif(trim(_trx_id),'') IS NULL THEN RAISE EXCEPTION 'Transaction reference required'; END IF; IF round(_amount,2) <> round(o.amount,2) THEN
    UPDATE payment_attempts SET status = 'amount_mismatch', raw = _raw, trx_id = _trx_id WHERE id = a.id;
    RETURN 'amount_mismatch';
  END IF;
  UPDATE payment_attempts SET status = 'success', trx_id = _trx_id, raw = _raw, verified_at = now() WHERE id = a.id;
  IF o.status = 'paid' THEN RETURN 'already_paid'; END IF;
  UPDATE orders SET status = 'paid', paid_at = now(), gateway = a.gateway WHERE id = o.id;
  IF o.plan_id IS NOT NULL THEN
    SELECT period INTO per FROM membership_plans WHERE id = o.plan_id;
    INSERT INTO memberships(user_id, plan_id, status, source, starts_at, expires_at, note)
    VALUES (o.user_id, o.plan_id, 'active', 'payment', now(), now() + period_interval(per), 'Order ' || o.order_number)
    ON CONFLICT (user_id, plan_id) DO UPDATE
      SET status = 'active', source = 'payment', note = EXCLUDED.note,
          starts_at = CASE WHEN memberships.expires_at > now() AND memberships.status = 'active' THEN memberships.starts_at ELSE now() END,
          expires_at = CASE WHEN memberships.expires_at > now() AND memberships.status = 'active' THEN memberships.expires_at ELSE now() END + period_interval(per);
  ELSE
    SELECT access_days INTO days FROM courses WHERE id = o.course_id;
    exp := CASE WHEN days IS NULL OR days <= 0 THEN NULL ELSE now() + make_interval(days => days) END;
    INSERT INTO enrollments(user_id, course_id, status, source, expires_at, note)
    VALUES (o.user_id, o.course_id, 'active', 'payment', exp, 'Order ' || o.order_number)
    ON CONFLICT (user_id, course_id) DO UPDATE
      SET status = 'active', source = 'payment', note = EXCLUDED.note,
          expires_at = CASE WHEN EXCLUDED.expires_at IS NULL THEN NULL
                            ELSE GREATEST(EXCLUDED.expires_at, coalesce(enrollments.expires_at, now()) + make_interval(days => days)) END;
  END IF;
  INSERT INTO audit_logs(actor_id, action, entity_type, entity_id, details)
  VALUES (o.user_id, 'payment.verified', 'order', o.id::text, jsonb_build_object('gateway', a.gateway, 'trx_id', _trx_id, 'amount', _amount));
  RETURN 'paid';
END $function$;

-- guard_account_roles() security_definer=yes
CREATE OR REPLACE FUNCTION public.guard_account_roles()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE k text; BEGIN PERFORM pg_advisory_xact_lock(hashtextextended(NEW.user_id::text,91)); SELECT key INTO k FROM roles WHERE id=NEW.role_id; IF EXISTS(SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=NEW.user_id AND ur.role_id<>NEW.role_id AND ((k IN('student','mentor','super_admin') AND r.key<>k) OR (k NOT IN('student','mentor','super_admin') AND r.key IN('student','mentor','super_admin')))) THEN RAISE EXCEPTION 'Incompatible account access types'; END IF; RETURN NEW; END $function$;

-- guard_assignment_completion() security_definer=no
CREATE OR REPLACE FUNCTION public.guard_assignment_completion()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$ BEGIN IF EXISTS(SELECT 1 FROM public.lessons WHERE id=NEW.lesson_id AND lesson_type='assignment') AND NOT EXISTS(SELECT 1 FROM public.assignment_submissions WHERE user_id=NEW.user_id AND lesson_id=NEW.lesson_id AND course_id=NEW.course_id AND status='graded' AND grade IS NOT NULL AND graded_by IS NOT NULL AND graded_at IS NOT NULL) THEN RAISE EXCEPTION 'Instructor grading required before assignment completion'; END IF; RETURN NEW; END $function$;

-- guard_cms_publication_batch2() security_definer=no
CREATE OR REPLACE FUNCTION public.guard_cms_publication_batch2()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE requires_publish boolean := false;
BEGIN
  IF auth.role() = 'service_role' THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;
  IF TG_OP = 'DELETE' THEN
    requires_publish := true;
  ELSIF TG_OP = 'INSERT' THEN
    requires_publish := NEW.status = 'published';
  ELSE
    requires_publish := OLD.status = 'published' OR NEW.status = 'published';
  END IF;
  IF requires_publish AND NOT COALESCE(public.has_permission(auth.uid(), 'cms.publish'), false) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Publication permission required';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$function$;

-- guard_compensation_terms() security_definer=no
CREATE OR REPLACE FUNCTION public.guard_compensation_terms()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$ BEGIN IF NEW.percentage<0 OR NEW.percentage>100 OR NEW.hold_days<0 OR NEW.hold_days>3650 OR NEW.settlement_days<1 OR NEW.settlement_days>365 THEN RAISE EXCEPTION 'Invalid compensation terms'; END IF; PERFORM 1 FROM courses WHERE id=NEW.course_id FOR UPDATE; IF NEW.enabled AND NOT EXISTS(SELECT 1 FROM course_mentors WHERE course_id=NEW.course_id AND mentor_id=NEW.mentor_id) THEN RAISE EXCEPTION 'Mentor must be assigned to this course'; END IF; IF NEW.enabled AND NEW.percentage+coalesce((SELECT sum(percentage) FROM mentor_compensation_terms WHERE course_id=NEW.course_id AND mentor_id<>NEW.mentor_id AND enabled),0)>100 THEN RAISE EXCEPTION 'Total mentor compensation exceeds 100 percent'; END IF; NEW.updated_at=now(); RETURN NEW; END $function$;

-- guard_course_builder() security_definer=no
CREATE OR REPLACE FUNCTION public.guard_course_builder()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
 IF NEW.status NOT IN ('draft','review','published','scheduled','unpublished','archived') THEN RAISE EXCEPTION 'Invalid course status'; END IF;
 IF auth.uid() IS NOT NULL AND (NEW.status IN ('published','scheduled') OR (TG_OP='UPDATE' AND OLD.status IN ('published','scheduled'))) AND NOT public.has_permission(auth.uid(),'courses.publish') THEN RAISE EXCEPTION 'Publishing permission required'; END IF;
 IF NEW.status='scheduled' AND (NEW.scheduled_at IS NULL OR NEW.scheduled_at<=now()) THEN RAISE EXCEPTION 'Choose a future publication time'; END IF;
 IF NEW.status<>'scheduled' THEN NEW.scheduled_at=NULL; END IF;
 IF cardinality(NEW.tags)>30 THEN RAISE EXCEPTION 'Maximum 30 tags'; END IF;
 RETURN NEW;
END $function$;

-- guard_course_history_delete() security_definer=yes
CREATE OR REPLACE FUNCTION public.guard_course_history_delete()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' AND (NOT public.has_permission(auth.uid(),'courses.update') OR NOT public.has_permission(auth.uid(),'courses.publish')) THEN RAISE EXCEPTION 'Course editing and publication permissions required'; END IF;
 IF EXISTS(SELECT 1 FROM public.enrollments WHERE course_id=OLD.id)
 OR EXISTS(SELECT 1 FROM public.orders o WHERE o.course_id=OLD.id AND (o.paid_at IS NOT NULL OR o.refunded_at IS NOT NULL OR o.status IN ('paid','refunded','refund_pending')
     OR EXISTS(SELECT 1 FROM public.mentor_earnings e WHERE e.order_id=o.id) OR EXISTS(SELECT 1 FROM public.finance_adjustments f WHERE f.order_id=o.id)
     OR EXISTS(SELECT 1 FROM public.payment_attempts a WHERE a.order_id=o.id AND a.verified_at IS NOT NULL)))
 OR EXISTS(SELECT 1 FROM public.lesson_progress WHERE course_id=OLD.id)
 OR EXISTS(SELECT 1 FROM public.quiz_attempts WHERE course_id=OLD.id)
 OR EXISTS(SELECT 1 FROM public.assignment_submissions WHERE course_id=OLD.id)
 OR EXISTS(SELECT 1 FROM public.certificates WHERE course_id=OLD.id)
 OR EXISTS(SELECT 1 FROM public.course_posts WHERE course_id=OLD.id)
 OR EXISTS(SELECT 1 FROM public.mentor_earnings WHERE course_id=OLD.id)
 OR EXISTS(SELECT 1 FROM public.mentor_payouts WHERE course_id=OLD.id)
 THEN RAISE EXCEPTION 'This course has student or financial history. Archive it instead to preserve those records.'; END IF;
 -- Abandoned / unpaid checkouts carry no money; remove them so the course can go.
 DELETE FROM public.orders WHERE course_id=OLD.id;
 DELETE FROM public.mentor_compensation_terms WHERE course_id=OLD.id;
 RETURN OLD;
END $function$;

-- guard_credential_copies() security_definer=no
CREATE OR REPLACE FUNCTION public.guard_credential_copies()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF (NEW.ciphertext IS DISTINCT FROM OLD.ciphertext OR NEW.iv IS DISTINCT FROM OLD.iv)
     AND NEW.ciphertext_next IS NOT DISTINCT FROM OLD.ciphertext_next THEN
    NEW.ciphertext_next := NULL; NEW.iv_next := NULL; NEW.key_version := NULL;
  END IF;
  NEW.row_version := coalesce(OLD.row_version, 0) + 1;
  RETURN NEW;
END $function$;

-- guard_curriculum_ownership() security_definer=no
CREATE OR REPLACE FUNCTION public.guard_curriculum_ownership()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$ BEGIN
 IF TG_OP='UPDATE' AND NEW.course_id<>OLD.course_id THEN RAISE EXCEPTION 'Existing curriculum cannot be moved between courses'; END IF;
 IF TG_TABLE_NAME='lessons' AND NEW.section_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.course_sections WHERE id=NEW.section_id AND course_id=NEW.course_id) THEN RAISE EXCEPTION 'Section must belong to this course'; END IF;
 RETURN NEW;
END $function$;

-- guard_earning_insert() security_definer=no
CREATE OR REPLACE FUNCTION public.guard_earning_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$ DECLARE original mentor_earnings; BEGIN IF NEW.currency<>'BDT' OR NEW.percentage<0 OR NEW.percentage>100 OR NEW.event_type NOT IN('earning','reversal') THEN RAISE EXCEPTION 'Invalid earning'; END IF; IF NEW.event_type='earning' THEN IF NEW.source_id IS NOT NULL OR NEW.amount<0 OR NEW.amount>NEW.eligible_revenue OR NOT EXISTS(SELECT 1 FROM orders o JOIN payment_attempts a ON a.order_id=o.id WHERE o.id=NEW.order_id AND a.id=NEW.attempt_id AND o.course_id=NEW.course_id AND o.status='paid' AND a.status='success' AND a.verified_at IS NOT NULL AND nullif(a.trx_id,'') IS NOT NULL AND round(a.amount,2)=round(o.amount,2) AND NEW.eligible_revenue=o.amount) THEN RAISE EXCEPTION 'Verified earning evidence required'; END IF; ELSE SELECT * INTO original FROM mentor_earnings WHERE id=NEW.source_id AND event_type='earning'; IF NOT FOUND OR NEW.mentor_id<>original.mentor_id OR NEW.course_id<>original.course_id OR NEW.order_id<>original.order_id OR NEW.attempt_id<>original.attempt_id OR NEW.amount<>-original.amount OR NEW.eligible_revenue<>-original.eligible_revenue OR NEW.percentage<>original.percentage OR NOT EXISTS(SELECT 1 FROM orders WHERE id=NEW.order_id AND status IN('refunded','cancelled')) THEN RAISE EXCEPTION 'Invalid reversal'; END IF; END IF; RETURN NEW; END $function$;

-- guard_earnings_immutable() security_definer=no
CREATE OR REPLACE FUNCTION public.guard_earnings_immutable()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$ BEGIN IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Earnings are immutable'; END IF; IF (to_jsonb(NEW)-'approved_at'-'approved_by'-'updated_at') IS DISTINCT FROM (to_jsonb(OLD)-'approved_at'-'approved_by'-'updated_at') OR OLD.approved_at IS NOT NULL THEN RAISE EXCEPTION 'Earning history cannot be changed'; END IF; NEW.updated_at=now(); RETURN NEW; END $function$;

-- guard_learning_record_integrity() security_definer=no
CREATE OR REPLACE FUNCTION public.guard_learning_record_integrity()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$ BEGIN
 IF TG_TABLE_NAME='lessons' THEN
  IF TG_OP='DELETE' THEN
   IF EXISTS(SELECT 1 FROM public.lesson_progress WHERE lesson_id=OLD.id) OR EXISTS(SELECT 1 FROM public.assignment_submissions WHERE lesson_id=OLD.id) OR EXISTS(SELECT 1 FROM public.quiz_attempts WHERE lesson_id=OLD.id) THEN RAISE EXCEPTION 'This lesson has learning records; hide it instead of deleting'; END IF;
  END IF;
 ELSIF TG_TABLE_NAME='quiz_questions' THEN
  IF NEW.lesson_id<>OLD.lesson_id THEN RAISE EXCEPTION 'Existing quiz questions cannot be moved between lessons'; END IF;
 ELSIF TG_TABLE_NAME='live_sessions' THEN
  IF NEW.course_id<>OLD.course_id THEN RAISE EXCEPTION 'Existing live sessions cannot be moved between courses'; END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $function$;

-- guard_mentor_account_link() security_definer=yes
CREATE OR REPLACE FUNCTION public.guard_mentor_account_link()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ BEGIN IF NEW.user_id IS NOT NULL AND (TG_OP='INSERT' OR NEW.user_id IS DISTINCT FROM OLD.user_id) AND NOT EXISTS(SELECT 1 FROM profiles p JOIN user_roles ur ON ur.user_id=p.id JOIN roles r ON r.id=ur.role_id WHERE p.id=NEW.user_id AND p.status='active' AND r.key='mentor') THEN RAISE EXCEPTION 'Linked account must be an authorized Mentor'; END IF; IF NEW.user_id IS NOT NULL AND EXISTS(SELECT 1 FROM mentors WHERE user_id=NEW.user_id AND id<>NEW.id) THEN RAISE EXCEPTION 'Account already has a mentor profile'; END IF; RETURN NEW; END $function$;

-- guard_mentor_payout() security_definer=yes
CREATE OR REPLACE FUNCTION public.guard_mentor_payout()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE earned numeric; reserved numeric; BEGIN IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Payout history cannot be deleted'; END IF; PERFORM pg_advisory_xact_lock(hashtextextended(NEW.mentor_id::text,101)); IF TG_OP='UPDATE' THEN IF OLD.status IN('paid','void') THEN RAISE EXCEPTION 'Finalized payout cannot be changed'; END IF; IF (to_jsonb(NEW)-'status'-'reference'-'paid_at'-'approved_at'-'approved_by'-'updated_at') IS DISTINCT FROM (to_jsonb(OLD)-'status'-'reference'-'paid_at'-'approved_at'-'approved_by'-'updated_at') THEN RAISE EXCEPTION 'Payout amount and identity cannot be changed'; END IF; IF NEW.status='paid' AND OLD.status<>'approved' THEN RAISE EXCEPTION 'Approve the payout before marking paid'; END IF; END IF;
IF NEW.status NOT IN('pending','approved','paid','void') OR NEW.amount<=0 OR NEW.period_end<NEW.period_start THEN RAISE EXCEPTION 'Invalid payout'; END IF; IF TG_OP='INSERT' AND (NEW.status<>'pending' OR NOT NEW.ledger_backed) THEN RAISE EXCEPTION 'New payouts must reserve approved ledger earnings'; END IF;
IF NEW.status='paid' AND (nullif(trim(NEW.reference),'') IS NULL OR NEW.paid_at IS NULL OR NEW.approved_at IS NULL) THEN RAISE EXCEPTION 'Approval and payment reference required'; END IF;
IF NEW.ledger_backed AND NEW.status<>'void' THEN SELECT coalesce(sum(amount),0) INTO earned FROM mentor_earnings WHERE mentor_id=NEW.mentor_id AND approved_at IS NOT NULL; SELECT coalesce(sum(amount),0) INTO reserved FROM mentor_payouts WHERE mentor_id=NEW.mentor_id AND id<>NEW.id AND status IN('pending','approved','paid'); IF NEW.amount+reserved>earned THEN RAISE EXCEPTION 'Payout exceeds approved balance; refunds or other settlements reduced available earnings'; END IF; END IF; NEW.updated_at=now(); RETURN NEW; END $function$;

-- guard_mentor_profile_presentation() security_definer=no
CREATE OR REPLACE FUNCTION public.guard_mentor_profile_presentation()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$ BEGIN IF account_access_type(auth.uid())='mentor' THEN IF NEW.id<>OLD.id OR NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.slug<>OLD.slug OR NEW.is_published<>OLD.is_published OR NEW.sort_order<>OLD.sort_order OR NEW.created_at<>OLD.created_at THEN RAISE EXCEPTION 'Mentor identity and publication are Academy-managed';END IF;END IF;RETURN NEW;END $function$;

-- guard_new_student_enrollment() security_definer=yes
CREATE OR REPLACE FUNCTION public.guard_new_student_enrollment()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ BEGIN IF TG_OP='INSERT' OR NEW.user_id<>OLD.user_id OR (NEW.status='active' AND OLD.status<>'active') THEN IF NOT is_student_only(NEW.user_id) THEN RAISE EXCEPTION 'Enrollment requires a Student account'; END IF; END IF; RETURN NEW; END $function$;

-- guard_policy_delete() security_definer=no
CREATE OR REPLACE FUNCTION public.guard_policy_delete()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$ BEGIN IF OLD.slug IN ('privacy','terms','refund-policy') AND auth.role() <> 'service_role' AND NOT public.has_permission(auth.uid(),'cms.publish') THEN RAISE EXCEPTION 'Publication permission required'; END IF; RETURN OLD; END $function$;

-- guard_policy_publication() security_definer=no
CREATE OR REPLACE FUNCTION public.guard_policy_publication()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE is_policy boolean; changed boolean;
BEGIN
 is_policy := NEW.slug IN ('privacy','terms','refund-policy');
 IF TG_OP='UPDATE' THEN
   is_policy := is_policy OR OLD.slug IN ('privacy','terms','refund-policy');
   changed := (to_jsonb(NEW)-'updated_at') IS DISTINCT FROM (to_jsonb(OLD)-'updated_at');
   IF is_policy AND changed AND (NEW.status='published' OR OLD.status='published') AND auth.role() <> 'service_role' AND NOT public.has_permission(auth.uid(),'cms.publish') THEN RAISE EXCEPTION 'Publication permission required'; END IF;
 ELSE
   IF is_policy AND NEW.status='published' AND auth.role() <> 'service_role' AND NOT public.has_permission(auth.uid(),'cms.publish') THEN RAISE EXCEPTION 'Publication permission required'; END IF;
 END IF;
 IF is_policy AND NEW.status='published' AND NEW.effective_date IS NULL AND auth.role() IN ('anon','authenticated') THEN RAISE EXCEPTION 'Set an effective date before publishing this policy'; END IF;
 RETURN NEW;
END $function$;

-- guard_redirect_paths() security_definer=no
CREATE OR REPLACE FUNCTION public.guard_redirect_paths()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$ BEGIN IF NOT public.safe_redirect_path(NEW.from_path) OR NOT public.safe_redirect_path(NEW.to_path) OR NEW.from_path=NEW.to_path THEN RAISE EXCEPTION 'Redirects must use distinct Hatmee paths'; END IF; RETURN NEW; END $function$;

-- guard_student_learning_write() security_definer=yes
CREATE OR REPLACE FUNCTION public.guard_student_learning_write()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ BEGIN IF TG_OP='INSERT' OR NEW.user_id<>OLD.user_id THEN IF NOT is_student_only(NEW.user_id) THEN RAISE EXCEPTION 'Student account required'; END IF; END IF; RETURN NEW; END $function$;

-- handle_new_user() security_definer=yes
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE intended text; BEGIN INSERT INTO profiles(id,full_name,email,phone) VALUES(NEW.id,coalesce(NEW.raw_user_meta_data->>'full_name',''),NEW.email,nullif(NEW.raw_user_meta_data->>'phone','')); intended:=coalesce(NEW.raw_app_meta_data->>'academy_role','student'); IF intended='super_admin' OR NOT EXISTS(SELECT 1 FROM roles WHERE key=intended) THEN RAISE EXCEPTION 'Invalid provisioning role'; END IF; INSERT INTO user_roles(user_id,role_id) SELECT NEW.id,id FROM roles WHERE key=intended; RETURN NEW; END $function$;

-- has_active_enrollment(_user_id uuid) security_definer=yes
CREATE OR REPLACE FUNCTION public.has_active_enrollment(_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (SELECT 1 FROM enrollments e WHERE e.user_id = _user_id AND e.status = 'active' AND (e.expires_at IS NULL OR e.expires_at > now()))
$function$;

-- has_permission(_user_id uuid, _permission text) security_definer=yes
CREATE OR REPLACE FUNCTION public.has_permission(_user_id uuid, _permission text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ SELECT coalesce((_user_id=auth.uid() OR auth.role()='service_role') AND EXISTS(SELECT 1 FROM profiles WHERE id=_user_id AND status='active') AND EXISTS(SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id LEFT JOIN role_permissions rp ON rp.role_id=r.id WHERE ur.user_id=_user_id AND (r.key='super_admin' OR (rp.permission_key=_permission AND r.key<>'student' AND (r.key<>'mentor' OR _permission IN('learning.announce','learning.grade','mentor.dashboard','mentor.earnings.view','mentor.curriculum.manage','mentor.students.view','mentor.profile.update'))))),false) $function$;

-- has_role(_user_id uuid, _role_key text) security_definer=yes
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role_key text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ SELECT coalesce((_user_id=auth.uid() OR auth.role()='service_role') AND EXISTS(SELECT 1 FROM profiles WHERE id=_user_id AND status='active') AND EXISTS(SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=_user_id AND r.key=_role_key),false) $function$;

-- is_enrolled(_user_id uuid, _course_id uuid) security_definer=yes
CREATE OR REPLACE FUNCTION public.is_enrolled(_user_id uuid, _course_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ SELECT (_user_id=auth.uid() OR has_permission(auth.uid(),'enrollments.view')) AND EXISTS(SELECT 1 FROM profiles WHERE id=_user_id AND status='active') AND is_student_only(_user_id) AND EXISTS(SELECT 1 FROM enrollments e WHERE e.user_id=_user_id AND e.course_id=_course_id AND e.status='active' AND(e.expires_at IS NULL OR e.expires_at>now())) $function$;

-- is_student_only(_user_id uuid) security_definer=yes
CREATE OR REPLACE FUNCTION public.is_student_only(_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = _user_id AND r.key = 'student')
     AND NOT EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = _user_id AND r.key <> 'student')
$function$;

-- log_site_settings_change() security_definer=yes
CREATE OR REPLACE FUNCTION public.log_site_settings_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'update', 'site_settings', '1', jsonb_build_object('before', to_jsonb(old), 'after', to_jsonb(new)));
  return new;
end; $function$;

-- my_permissions() security_definer=yes
CREATE OR REPLACE FUNCTION public.my_permissions()
 RETURNS TABLE(permission_key text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ SELECT p.key FROM permissions p WHERE has_permission(auth.uid(),p.key) $function$;

-- my_roles() security_definer=yes
CREATE OR REPLACE FUNCTION public.my_roles()
 RETURNS TABLE(role_key text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select r.key from public.user_roles ur join public.roles r on r.id = ur.role_id where ur.user_id = auth.uid()
$function$;

-- order_gateway_verified(_order uuid) security_definer=yes
CREATE OR REPLACE FUNCTION public.order_gateway_verified(_order uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ SELECT EXISTS(SELECT 1 FROM orders o JOIN payment_attempts a ON a.order_id=o.id WHERE o.id=_order AND a.status='success' AND a.verified_at IS NOT NULL AND nullif(a.trx_id,'') IS NOT NULL AND round(a.amount,2)=round(o.amount,2)) $function$;

-- period_interval(_period text) security_definer=no
CREATE OR REPLACE FUNCTION public.period_interval(_period text)
 RETURNS interval
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case _period when 'yearly' then interval '1 year' when 'six_monthly' then interval '6 months' else interval '1 month' end $function$;

-- prepare_student_deletion(_user uuid) security_definer=yes
CREATE OR REPLACE FUNCTION public.prepare_student_deletion(_user uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE removed int;
BEGIN
 IF NOT public.is_student_only(_user) THEN RAISE EXCEPTION 'Only student accounts can be deleted here.'; END IF;
 IF EXISTS(SELECT 1 FROM public.orders o WHERE o.user_id=_user AND (o.paid_at IS NOT NULL OR o.refunded_at IS NOT NULL OR o.status IN ('paid','refunded','refund_pending')
     OR EXISTS(SELECT 1 FROM public.mentor_earnings e WHERE e.order_id=o.id) OR EXISTS(SELECT 1 FROM public.finance_adjustments f WHERE f.order_id=o.id)
     OR EXISTS(SELECT 1 FROM public.payment_attempts a WHERE a.order_id=o.id AND a.verified_at IS NOT NULL)))
 OR EXISTS(SELECT 1 FROM public.certificates WHERE user_id=_user)
 THEN RAISE EXCEPTION 'This student has paid orders or certificates. Suspend the account instead to keep financial records.'; END IF;
 DELETE FROM public.orders WHERE user_id=_user;
 GET DIAGNOSTICS removed = ROW_COUNT;
 RETURN jsonb_build_object('unpaid_orders_removed', removed);
END $function$;

-- protect_profile_fields() security_definer=yes
CREATE OR REPLACE FUNCTION public.protect_profile_fields()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ BEGIN IF auth.role()<>'service_role' AND NOT has_permission(auth.uid(),'users.manage') THEN IF auth.uid() IS DISTINCT FROM OLD.id THEN RAISE EXCEPTION 'Cannot edit another profile'; END IF; NEW.status:=OLD.status;NEW.email:=OLD.email; END IF; RETURN NEW; END $function$;

-- public_lesson_preview(_course_slug text, _lesson_id uuid) security_definer=no
CREATE OR REPLACE FUNCTION public.public_lesson_preview(_course_slug text, _lesson_id uuid)
 RETURNS TABLE(id uuid, title text, lesson_type text, video_url text, body text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT l.id, l.title, l.lesson_type, l.video_url, l.body
  FROM public.lessons l
  JOIN public.courses c ON c.id = l.course_id
  WHERE c.slug = _course_slug AND c.status = 'published'
    AND l.id = _lesson_id AND l.is_published AND l.is_preview;
$function$;

-- publish_due_courses() security_definer=yes
CREATE OR REPLACE FUNCTION public.publish_due_courses()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE job bigint; BEGIN
 PERFORM pg_advisory_xact_lock(781241);
 UPDATE public.courses SET status='published',published_at=now(),scheduled_at=NULL WHERE status='scheduled' AND scheduled_at<=now();
 IF NOT EXISTS(SELECT 1 FROM public.courses WHERE status='scheduled') THEN SELECT jobid INTO job FROM cron.job WHERE jobname='hatmee-publish-courses'; IF job IS NOT NULL THEN PERFORM cron.unschedule(job); END IF; END IF;
END $function$;

-- record_mentor_order_event() security_definer=yes
CREATE OR REPLACE FUNCTION public.record_mentor_order_event()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE a payment_attempts;t mentor_compensation_terms;e mentor_earnings;due timestamptz;remaining numeric;allocation numeric; BEGIN IF NEW.course_id IS NULL OR NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF; IF NEW.status='paid' THEN SELECT * INTO a FROM payment_attempts WHERE order_id=NEW.id AND status='success' AND verified_at IS NOT NULL AND nullif(trx_id,'') IS NOT NULL AND round(amount,2)=round(NEW.amount,2) ORDER BY verified_at LIMIT 1;IF NOT FOUND THEN RAISE EXCEPTION 'Successful verified payment required';END IF;PERFORM 1 FROM courses WHERE id=NEW.course_id FOR SHARE;remaining:=NEW.amount;FOR t IN SELECT mt.* FROM mentor_compensation_terms mt JOIN course_mentors cm USING(course_id,mentor_id) WHERE mt.course_id=NEW.course_id AND mt.enabled AND mt.percentage>0 ORDER BY mt.mentor_id LOOP due:=coalesce(NEW.paid_at,a.verified_at)+make_interval(days=>t.hold_days);due:=to_timestamp(ceil(extract(epoch FROM due)/(t.settlement_days*86400))*(t.settlement_days*86400));allocation:=least(remaining,round(NEW.amount*t.percentage/100,2));remaining:=remaining-allocation;INSERT INTO mentor_earnings(mentor_id,course_id,order_id,attempt_id,event_type,percentage,eligible_revenue,amount,currency,eligible_at) VALUES(t.mentor_id,NEW.course_id,NEW.id,a.id,'earning',t.percentage,NEW.amount,allocation,NEW.currency,due) ON CONFLICT DO NOTHING;END LOOP;ELSIF NEW.status IN('refunded','cancelled') THEN FOR e IN SELECT * FROM mentor_earnings WHERE order_id=NEW.id AND event_type='earning' LOOP PERFORM pg_advisory_xact_lock(hashtextextended(e.mentor_id::text,101));INSERT INTO mentor_earnings(mentor_id,course_id,order_id,attempt_id,event_type,source_id,percentage,eligible_revenue,amount,currency,eligible_at,approved_at,approved_by) VALUES(e.mentor_id,e.course_id,e.order_id,e.attempt_id,'reversal',e.id,e.percentage,-e.eligible_revenue,-e.amount,e.currency,e.eligible_at,e.approved_at,e.approved_by) ON CONFLICT DO NOTHING;END LOOP;END IF;RETURN NEW;END $function$;

-- resolve_public_redirect(_path text) security_definer=no
CREATE OR REPLACE FUNCTION public.resolve_public_redirect(_path text)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$ SELECT r.to_path FROM public.redirects r WHERE r.from_path=_path AND public.safe_redirect_path(_path) AND public.safe_redirect_path(r.to_path) AND r.from_path<>r.to_path LIMIT 1 $function$;

-- safe_redirect_path(_path text) security_definer=no
CREATE OR REPLACE FUNCTION public.safe_redirect_path(_path text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$ SELECT coalesce(length(_path) BETWEEN 1 AND 300 AND left(_path,1)='/' AND left(_path,2)<>'//' AND _path !~ '[[:cntrl:][:space:]\\]' AND _path !~* '%(2f|5c|0[0-9a-f]|1[0-9a-f]|7f|25)' ,false) $function$;

-- save_compensation_terms(_course uuid, _mentor uuid, _percentage numeric, _hold integer, _schedule integer, _enabled boolean, _actor uuid) security_definer=no
CREATE OR REPLACE FUNCTION public.save_compensation_terms(_course uuid, _mentor uuid, _percentage numeric, _hold integer, _schedule integer, _enabled boolean, _actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$ DECLARE saved mentor_compensation_terms; BEGIN IF auth.role()<>'service_role' OR NOT has_permission(_actor,'mentors.compensation.manage') THEN RAISE EXCEPTION 'Not allowed'; END IF; INSERT INTO mentor_compensation_terms(course_id,mentor_id,percentage,hold_days,settlement_days,enabled,updated_by) VALUES(_course,_mentor,_percentage,_hold,_schedule,_enabled,_actor) ON CONFLICT(course_id,mentor_id) DO UPDATE SET percentage=excluded.percentage,hold_days=excluded.hold_days,settlement_days=excluded.settlement_days,enabled=excluded.enabled,updated_by=_actor RETURNING * INTO saved; INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,details) VALUES(_actor,'compensation.terms','course',_course::text,jsonb_build_object('mentor_id',_mentor,'percentage',_percentage,'hold_days',_hold,'settlement_days',_schedule)); RETURN to_jsonb(saved); END $function$;

-- save_course_builder(_id uuid, _values jsonb, _mentors uuid[]) security_definer=no
CREATE OR REPLACE FUNCTION public.save_course_builder(_id uuid, _values jsonb, _mentors uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE r public.courses; oldrow public.courses; data jsonb;
BEGIN
 IF NOT public.has_permission(auth.uid(),'courses.update') THEN RAISE EXCEPTION 'Course edit permission required'; END IF;
 IF _id IS NULL THEN
  INSERT INTO public.courses(title,slug) VALUES(_values->>'title',_values->>'slug') RETURNING * INTO oldrow;
 ELSE SELECT * INTO oldrow FROM public.courses WHERE id=_id FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Course not found'; END IF; END IF;
 data=to_jsonb(oldrow)||(_values-'id'-'created_at'-'updated_at'-'published_at');
 r=jsonb_populate_record(NULL::public.courses,data);
 UPDATE public.courses SET title=r.title,slug=r.slug,subtitle=r.subtitle,category_id=r.category_id,cover_url=r.cover_url,preview_video_url=r.preview_video_url,description=r.description,outcomes=r.outcomes,audience=r.audience,requirements=r.requirements,offer_label=r.offer_label,offer_ends_at=r.offer_ends_at,level=r.level,delivery=r.delivery,price=r.price,sale_price=r.sale_price,access_days=r.access_days,duration_text=r.duration_text,is_featured=r.is_featured,status=r.status,seo_title=r.seo_title,seo_description=r.seo_description,tags=r.tags,scheduled_at=r.scheduled_at WHERE id=oldrow.id RETURNING * INTO r;
 DELETE FROM public.course_mentors WHERE course_id=r.id;
 INSERT INTO public.course_mentors(course_id,mentor_id) SELECT r.id,unnest(coalesce(_mentors,'{}'));
 RETURN to_jsonb(r)||jsonb_build_object('mentor_ids',coalesce(_mentors,'{}'));
END $function$;

-- set_course_home_pin(_id uuid, _pinned boolean, _position integer) security_definer=no
CREATE OR REPLACE FUNCTION public.set_course_home_pin(_id uuid, _pinned boolean, _position integer)
 RETURNS courses
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE result public.courses;
BEGIN
 IF NOT public.has_permission(auth.uid(),'courses.update') OR NOT public.has_permission(auth.uid(),'courses.publish') THEN RAISE EXCEPTION 'Course editing and publication permissions required'; END IF;
 IF _position IS NULL OR _position<1 OR _position>100000 THEN RAISE EXCEPTION 'Enter a positive whole-number position'; END IF;
 PERFORM pg_advisory_xact_lock(781242);
 SELECT * INTO result FROM public.courses WHERE id=_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Course not found'; END IF;
 WITH ranked AS (SELECT id,row_number() OVER(ORDER BY home_order,published_at DESC NULLS LAST,id)::integer pos FROM public.courses WHERE is_featured AND id<>_id)
 UPDATE public.courses c SET home_order=CASE WHEN _pinned AND ranked.pos>=_position THEN ranked.pos+1 ELSE ranked.pos END FROM ranked WHERE c.id=ranked.id;
 UPDATE public.courses SET is_featured=_pinned,home_order=_position WHERE id=_id RETURNING * INTO result;
 RETURN result;
END $function$;

-- set_published_at() security_definer=no
CREATE OR REPLACE FUNCTION public.set_published_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if new.status = 'published' and new.published_at is null then new.published_at := now(); end if;
  return new;
end; $function$;

-- set_updated_at() security_definer=no
CREATE OR REPLACE FUNCTION public.set_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin new.updated_at = now(); return new; end; $function$;

-- slug_redirect() security_definer=yes
CREATE OR REPLACE FUNCTION public.slug_redirect()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare prefix text := tg_argv[0];
begin
  if new.slug is distinct from old.slug then
    insert into public.redirects(from_path, to_path) values (prefix || old.slug, prefix || new.slug)
    on conflict (from_path) do update set to_path = excluded.to_path;
    update public.redirects set to_path = prefix || new.slug where to_path = prefix || old.slug;
    delete from public.redirects where from_path = prefix || new.slug;
  end if;
  return new;
end; $function$;

-- store_contact_inquiry(_name text, _email text, _phone text, _category text, _message text) security_definer=no
CREATE OR REPLACE FUNCTION public.store_contact_inquiry(_name text, _email text, _phone text, _category text, _message text)
 RETURNS contact_messages
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE saved public.contact_messages;
BEGIN
IF length(trim(_name)) NOT BETWEEN 2 AND 100 OR length(_email)>255 OR _email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' OR length(_phone)>30 OR length(trim(_message)) NOT BETWEEN 5 AND 3000 OR _category NOT IN ('general','courses','enrollment','payments','membership','technical') THEN RAISE EXCEPTION 'Invalid inquiry'; END IF;
PERFORM pg_advisory_xact_lock(hashtextextended(lower(trim(_email)), 0));
IF (SELECT count(*) FROM public.contact_messages WHERE lower(email)=lower(trim(_email)) AND created_at > now()-interval '1 hour') >= 5 THEN RAISE EXCEPTION 'Too many enquiries. Please try again later.'; END IF;
INSERT INTO public.contact_messages(name,email,phone,category,message) VALUES(trim(_name),lower(trim(_email)),trim(_phone),_category,trim(_message)) RETURNING * INTO saved;
RETURN saved;
END; $function$;

-- support_chat_guard() security_definer=no
CREATE OR REPLACE FUNCTION public.support_chat_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$ BEGIN IF NEW.intake NOT IN('membership','live_chat') OR (NEW.intake='membership' AND NEW.user_id IS NULL) OR length(NEW.guest_name)>100 OR length(coalesce(NEW.guest_email,''))>255 THEN RAISE EXCEPTION 'Invalid support conversation'; END IF; RETURN NEW; END $function$;

-- support_guest_recover(_recovery text, _newtoken text, _newrecovery text) security_definer=no
CREATE OR REPLACE FUNCTION public.support_guest_recover(_recovery text, _newtoken text, _newrecovery text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$ DECLARE tid uuid; BEGIN IF auth.role()<>'service_role' OR _recovery !~ '^[a-f0-9]{64}$' OR _newtoken !~ '^[a-f0-9]{64}$' OR _newrecovery !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Not allowed'; END IF; UPDATE support_guest_access SET token_hash=_newtoken,recovery_hash=_newrecovery WHERE recovery_hash=_recovery AND revoked_at IS NULL AND expires_at>now() RETURNING ticket_id INTO tid; IF tid IS NULL THEN RAISE EXCEPTION 'Conversation unavailable'; END IF; RETURN tid; END $function$;

-- support_guest_send(_token text, _body text, _message uuid) security_definer=no
CREATE OR REPLACE FUNCTION public.support_guest_send(_token text, _body text, _message uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$ DECLARE tid uuid;mid uuid; BEGIN IF auth.role()<>'service_role' OR length(_body) NOT BETWEEN 1 AND 5000 THEN RAISE EXCEPTION 'Not allowed'; END IF; SELECT ticket_id INTO tid FROM support_guest_access WHERE token_hash=_token AND revoked_at IS NULL AND expires_at>now() FOR UPDATE; IF tid IS NULL THEN RAISE EXCEPTION 'Conversation unavailable'; END IF; INSERT INTO ticket_messages(ticket_id,body,client_message_id) VALUES(tid,_body,_message) ON CONFLICT(ticket_id,client_message_id) WHERE client_message_id IS NOT NULL DO NOTHING RETURNING id INTO mid; IF mid IS NULL THEN SELECT id INTO mid FROM ticket_messages WHERE ticket_id=tid AND client_message_id=_message; ELSE UPDATE support_tickets SET status='open',last_activity_at=now() WHERE id=tid; END IF; RETURN mid; END $function$;

-- support_guest_start(_token text, _recovery text, _body text, _message uuid, _name text, _email text) security_definer=no
CREATE OR REPLACE FUNCTION public.support_guest_start(_token text, _recovery text, _body text, _message uuid, _name text, _email text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$ DECLARE tid uuid; BEGIN IF auth.role()<>'service_role' OR length(_body) NOT BETWEEN 1 AND 5000 OR _token !~ '^[a-f0-9]{64}$' OR _recovery !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Not allowed'; END IF; PERFORM pg_advisory_xact_lock(hashtextextended(_message::text,482)); SELECT a.ticket_id INTO tid FROM support_guest_access a JOIN ticket_messages m ON m.ticket_id=a.ticket_id WHERE m.client_message_id=_message AND a.token_hash=_token; IF tid IS NOT NULL THEN RETURN tid; END IF; INSERT INTO support_tickets(ticket_number,intake,subject,category,guest_name,guest_email) VALUES('CHAT-'||gen_random_uuid()::text,'live_chat','Live chat','general',_name,nullif(_email,'')) RETURNING id INTO tid; INSERT INTO support_guest_access(ticket_id,token_hash,recovery_hash,expires_at) VALUES(tid,_token,_recovery,now()+interval '30 days'); INSERT INTO ticket_messages(ticket_id,body,client_message_id) VALUES(tid,_body,_message); RETURN tid; END $function$;

-- support_rate_limit(_key text, _limit integer, _seconds integer) security_definer=no
CREATE OR REPLACE FUNCTION public.support_rate_limit(_key text, _limit integer, _seconds integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$ DECLARE n integer; BEGIN IF auth.role()<>'service_role' OR _limit<1 OR _seconds<1 THEN RAISE EXCEPTION 'Not allowed'; END IF; INSERT INTO support_abuse_windows(key_hash) VALUES(_key) ON CONFLICT(key_hash) DO UPDATE SET hits=CASE WHEN support_abuse_windows.window_start<now()-make_interval(secs=>_seconds) THEN 1 ELSE support_abuse_windows.hits+1 END,window_start=CASE WHEN support_abuse_windows.window_start<now()-make_interval(secs=>_seconds) THEN now() ELSE support_abuse_windows.window_start END,updated_at=now() RETURNING hits INTO n; RETURN n<=_limit; END $function$;

-- support_student_send(_user uuid, _body text, _message uuid) security_definer=no
CREATE OR REPLACE FUNCTION public.support_student_send(_user uuid, _body text, _message uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$ DECLARE tid uuid; mid uuid; BEGIN IF auth.role()<>'service_role' OR NOT is_student_only(_user) OR NOT EXISTS(SELECT 1 FROM profiles WHERE id=_user AND status='active') OR length(_body) NOT BETWEEN 1 AND 5000 THEN RAISE EXCEPTION 'Not allowed'; END IF; PERFORM pg_advisory_xact_lock(hashtextextended(_user::text,422)); SELECT id INTO tid FROM support_tickets WHERE user_id=_user AND intake='live_chat'; IF tid IS NULL THEN INSERT INTO support_tickets(ticket_number,user_id,intake,subject,category) VALUES('CHAT-'||gen_random_uuid()::text,_user,'live_chat','Live chat','general') RETURNING id INTO tid; END IF; INSERT INTO ticket_messages(ticket_id,author_id,body,client_message_id) VALUES(tid,_user,_body,_message) ON CONFLICT(ticket_id,client_message_id) WHERE client_message_id IS NOT NULL DO NOTHING RETURNING id INTO mid; IF mid IS NOT NULL THEN UPDATE support_tickets SET status='open',last_activity_at=now() WHERE id=tid; END IF; RETURN tid; END $function$;

-- transition_mentor_settlement(_id uuid, _status text, _reference text, _actor uuid) security_definer=no
CREATE OR REPLACE FUNCTION public.transition_mentor_settlement(_id uuid, _status text, _reference text, _actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$ DECLARE saved mentor_payouts; BEGIN IF auth.role()<>'service_role' OR NOT has_permission(_actor,'mentors.compensation.manage') THEN RAISE EXCEPTION 'Not allowed'; END IF; SELECT * INTO saved FROM mentor_payouts WHERE id=_id FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Payout not found'; END IF; IF saved.status=_status THEN RETURN to_jsonb(saved); END IF; IF NOT ((saved.status='pending' AND _status IN('approved','void')) OR (saved.status='approved' AND _status IN('paid','void'))) THEN RAISE EXCEPTION 'Invalid payout transition'; END IF; UPDATE mentor_payouts SET status=_status,reference=CASE WHEN _status='paid' THEN _reference ELSE reference END,paid_at=CASE WHEN _status='paid' THEN now() ELSE NULL END,approved_at=CASE WHEN _status='approved' THEN now() ELSE approved_at END,approved_by=CASE WHEN _status='approved' THEN _actor ELSE approved_by END WHERE id=_id RETURNING * INTO saved; INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,details) VALUES(_actor,'payout.'||_status,'mentor_payouts',_id::text,jsonb_build_object('reference',CASE WHEN _status='paid' THEN _reference ELSE '' END)); RETURN to_jsonb(saved); END $function$;

-- verify_certificate(_code text) security_definer=yes
CREATE OR REPLACE FUNCTION public.verify_certificate(_code text)
 RETURNS TABLE(code text, student_name text, course_title text, issued_at timestamp with time zone, revoked boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT code, student_name, course_title, issued_at, revoked FROM certificates WHERE code = upper(_code) LIMIT 1
$function$;

