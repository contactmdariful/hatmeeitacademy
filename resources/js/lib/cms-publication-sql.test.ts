// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { beforeAll, afterAll, beforeEach, describe, expect, it } from 'vitest';

const db = new PGlite();
beforeAll(async () => {
  await db.exec(`CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '00000000-0000-0000-0000-000000000001'::uuid $$;
    CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$ SELECT current_setting('test.auth_role',true) $$;
    CREATE FUNCTION public.has_permission(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT current_setting('test.publish',true)='yes' $$;
    CREATE TABLE public.pages(id int PRIMARY KEY,status text,body text);
    CREATE TABLE public.blog_posts(LIKE public.pages INCLUDING ALL);`);
  await db.exec(await readFile(new URL('../../supabase/migrations/20261031083010_d8c895d6-3c80-4148-936a-5086f30d87b8.sql', import.meta.url), 'utf8'));
});
afterAll(async () => { await db.close(); });
beforeEach(async () => {
  await db.exec(`SELECT set_config('test.auth_role','service_role',false); DELETE FROM pages; DELETE FROM blog_posts;
    INSERT INTO pages VALUES(1,'draft','original'),(2,'published','original');
    INSERT INTO blog_posts SELECT * FROM pages;
    SELECT set_config('test.auth_role','authenticated',false),set_config('test.publish','no',false);`);
});

describe.each(['pages','blog_posts'])('%s publication SQL in isolated Postgres', table => {
  it('permits draft editing without publication permission', async () => {
    await db.exec(`UPDATE ${table} SET body='draft edit' WHERE id=1`);
    expect((await db.query<{body:string}>(`SELECT body FROM ${table} WHERE id=1`)).rows[0]?.body).toBe('draft edit');
  });
  it.each([
    `INSERT INTO TABLE_NAME VALUES(3,'published','new')`,
    `UPDATE TABLE_NAME SET status='published' WHERE id=1`,
    `UPDATE TABLE_NAME SET body='changed' WHERE id=2`,
    `UPDATE TABLE_NAME SET status='archived' WHERE id=2`,
    `DELETE FROM TABLE_NAME WHERE id=1`,
    `DELETE FROM TABLE_NAME WHERE id=2`,
  ])('rejects an unauthorized write: %s', async sql => {
    await expect(db.exec(sql.replaceAll('TABLE_NAME',table))).rejects.toMatchObject({ code: '42501' });
    expect((await db.query<{count:number}>(`SELECT count(*)::int AS count FROM ${table}`)).rows[0]?.count).toBe(2);
    expect((await db.query<{body:string}>(`SELECT body FROM ${table} WHERE id=2`)).rows[0]?.body).toBe('original');
  });
  it('allows publisher live edits', async () => {
    await db.exec(`SELECT set_config('test.publish','yes',false); UPDATE ${table} SET body='published edit' WHERE id=2`);
    expect((await db.query<{body:string}>(`SELECT body FROM ${table} WHERE id=2`)).rows[0]?.body).toBe('published edit');
  });
  it('retains trusted service operations', async () => {
    await db.exec(`SELECT set_config('test.auth_role','service_role',false); UPDATE ${table} SET body='service edit' WHERE id=2`);
    expect((await db.query<{body:string}>(`SELECT body FROM ${table} WHERE id=2`)).rows[0]?.body).toBe('service edit');
  });
  it('rolls back the whole statement when a live row is included', async () => {
    await expect(db.exec(`UPDATE ${table} SET body='partial write'`)).rejects.toMatchObject({ code:'42501' });
    expect((await db.query<{body:string}>(`SELECT body FROM ${table} ORDER BY id`)).rows.map(r=>r.body)).toEqual(['original','original']);
  });
});