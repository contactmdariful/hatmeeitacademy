export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      announcements: {
        Row: {
          body: string
          course_id: string
          created_at: string
          created_by: string | null
          id: string
          title: string
          updated_at: string
        }
        Insert: {
          body?: string
          course_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          course_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcements_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      app_settings: {
        Row: {
          config: Json
          created_at: string
          section: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          config?: Json
          created_at?: string
          section: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          config?: Json
          created_at?: string
          section?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      assignment_submissions: {
        Row: {
          body: string
          course_id: string
          created_at: string
          feedback: string
          grade: number | null
          graded_at: string | null
          graded_by: string | null
          id: string
          lesson_id: string
          link_url: string | null
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          body?: string
          course_id: string
          created_at?: string
          feedback?: string
          grade?: number | null
          graded_at?: string | null
          graded_by?: string | null
          id?: string
          lesson_id: string
          link_url?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string
          course_id?: string
          created_at?: string
          feedback?: string
          grade?: number | null
          graded_at?: string | null
          graded_by?: string | null
          id?: string
          lesson_id?: string
          link_url?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assignment_submissions_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignment_submissions_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignment_submissions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          details: Json
          entity_id: string | null
          entity_type: string
          id: number
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          details?: Json
          entity_id?: string | null
          entity_type: string
          id?: never
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          details?: Json
          entity_id?: string | null
          entity_type?: string
          id?: never
        }
        Relationships: []
      }
      blog_categories: {
        Row: {
          created_at: string
          id: string
          name: string
          slug: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      blog_posts: {
        Row: {
          author_name: string
          body: string
          category_id: string | null
          cover_url: string | null
          created_at: string
          excerpt: string
          id: string
          published_at: string | null
          seo_description: string
          seo_title: string
          slug: string
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          author_name?: string
          body?: string
          category_id?: string | null
          cover_url?: string | null
          created_at?: string
          excerpt?: string
          id?: string
          published_at?: string | null
          seo_description?: string
          seo_title?: string
          slug: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          author_name?: string
          body?: string
          category_id?: string | null
          cover_url?: string | null
          created_at?: string
          excerpt?: string
          id?: string
          published_at?: string | null
          seo_description?: string
          seo_title?: string
          slug?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "blog_posts_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "blog_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      certificates: {
        Row: {
          code: string
          course_id: string
          course_title: string
          id: string
          issued_at: string
          revoked: boolean
          student_name: string
          user_id: string
        }
        Insert: {
          code: string
          course_id: string
          course_title: string
          id?: string
          issued_at?: string
          revoked?: boolean
          student_name: string
          user_id: string
        }
        Update: {
          code?: string
          course_id?: string
          course_title?: string
          id?: string
          issued_at?: string
          revoked?: boolean
          student_name?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "certificates_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificates_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_messages: {
        Row: {
          category: string
          created_at: string
          email: string
          id: string
          message: string
          name: string
          phone: string
          status: string
          updated_at: string
        }
        Insert: {
          category?: string
          created_at?: string
          email: string
          id?: string
          message: string
          name: string
          phone?: string
          status?: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          email?: string
          id?: string
          message?: string
          name?: string
          phone?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      course_categories: {
        Row: {
          created_at: string
          description: string
          id: string
          name: string
          slug: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string
          id?: string
          name: string
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          name?: string
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      course_mentors: {
        Row: {
          course_id: string
          mentor_id: string
        }
        Insert: {
          course_id: string
          mentor_id: string
        }
        Update: {
          course_id?: string
          mentor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_mentors_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_mentors_mentor_id_fkey"
            columns: ["mentor_id"]
            isOneToOne: false
            referencedRelation: "mentors"
            referencedColumns: ["id"]
          },
        ]
      }
      course_posts: {
        Row: {
          body: string
          course_id: string
          created_at: string
          id: string
          is_staff: boolean
          parent_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          body: string
          course_id: string
          created_at?: string
          id?: string
          is_staff?: boolean
          parent_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string
          course_id?: string
          created_at?: string
          id?: string
          is_staff?: boolean
          parent_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_posts_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_posts_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "course_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_posts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      course_public_revision: {
        Row: {
          id: number
          updated_at: string
          version: number
        }
        Insert: {
          id: number
          updated_at?: string
          version?: number
        }
        Update: {
          id?: number
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      course_sections: {
        Row: {
          course_id: string
          created_at: string
          id: string
          sort_order: number
          title: string
          updated_at: string
        }
        Insert: {
          course_id: string
          created_at?: string
          id?: string
          sort_order?: number
          title: string
          updated_at?: string
        }
        Update: {
          course_id?: string
          created_at?: string
          id?: string
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_sections_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      courses: {
        Row: {
          access_days: number | null
          audience: string
          category_id: string | null
          cover_url: string | null
          created_at: string
          delivery: string
          description: string
          duration_text: string
          home_order: number
          id: string
          is_featured: boolean
          level: string
          offer_ends_at: string | null
          offer_label: string
          outcomes: string
          preview_video_url: string | null
          price: number
          published_at: string | null
          requirements: string
          sale_price: number | null
          scheduled_at: string | null
          seo_description: string
          seo_title: string
          slug: string
          status: string
          subtitle: string
          tags: string[]
          title: string
          updated_at: string
        }
        Insert: {
          access_days?: number | null
          audience?: string
          category_id?: string | null
          cover_url?: string | null
          created_at?: string
          delivery?: string
          description?: string
          duration_text?: string
          home_order?: number
          id?: string
          is_featured?: boolean
          level?: string
          offer_ends_at?: string | null
          offer_label?: string
          outcomes?: string
          preview_video_url?: string | null
          price?: number
          published_at?: string | null
          requirements?: string
          sale_price?: number | null
          scheduled_at?: string | null
          seo_description?: string
          seo_title?: string
          slug: string
          status?: string
          subtitle?: string
          tags?: string[]
          title: string
          updated_at?: string
        }
        Update: {
          access_days?: number | null
          audience?: string
          category_id?: string | null
          cover_url?: string | null
          created_at?: string
          delivery?: string
          description?: string
          duration_text?: string
          home_order?: number
          id?: string
          is_featured?: boolean
          level?: string
          offer_ends_at?: string | null
          offer_label?: string
          outcomes?: string
          preview_video_url?: string | null
          price?: number
          published_at?: string | null
          requirements?: string
          sale_price?: number | null
          scheduled_at?: string | null
          seo_description?: string
          seo_title?: string
          slug?: string
          status?: string
          subtitle?: string
          tags?: string[]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "courses_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "course_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      enrollments: {
        Row: {
          completed_at: string | null
          course_id: string
          created_at: string
          expires_at: string | null
          granted_by: string | null
          id: string
          note: string
          source: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          completed_at?: string | null
          course_id: string
          created_at?: string
          expires_at?: string | null
          granted_by?: string | null
          id?: string
          note?: string
          source?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          course_id?: string
          created_at?: string
          expires_at?: string | null
          granted_by?: string | null
          id?: string
          note?: string
          source?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "enrollments_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enrollments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      faqs: {
        Row: {
          answer: string
          created_at: string
          id: string
          is_published: boolean
          question: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          answer: string
          created_at?: string
          id?: string
          is_published?: boolean
          question: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          answer?: string
          created_at?: string
          id?: string
          is_published?: boolean
          question?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      finance_adjustments: {
        Row: {
          amount: number
          created_at: string
          created_by: string
          id: string
          kind: string
          occurred_on: string
          order_id: string | null
          reason: string
        }
        Insert: {
          amount: number
          created_at?: string
          created_by?: string
          id?: string
          kind: string
          occurred_on?: string
          order_id?: string | null
          reason: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string
          id?: string
          kind?: string
          occurred_on?: string
          order_id?: string | null
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "finance_adjustments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      home_sections: {
        Row: {
          body: string
          created_at: string
          cta_label: string
          cta_url: string
          cta2_label: string
          cta2_url: string
          eyebrow: string
          footnote: string
          heading: string
          image_url: string | null
          is_enabled: boolean
          items: Json
          key: string
          label: string
          sort_order: number
          subheading: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          body?: string
          created_at?: string
          cta_label?: string
          cta_url?: string
          cta2_label?: string
          cta2_url?: string
          eyebrow?: string
          footnote?: string
          heading?: string
          image_url?: string | null
          is_enabled?: boolean
          items?: Json
          key: string
          label: string
          sort_order?: number
          subheading?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          body?: string
          created_at?: string
          cta_label?: string
          cta_url?: string
          cta2_label?: string
          cta2_url?: string
          eyebrow?: string
          footnote?: string
          heading?: string
          image_url?: string | null
          is_enabled?: boolean
          items?: Json
          key?: string
          label?: string
          sort_order?: number
          subheading?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      integration_credentials: {
        Row: {
          ciphertext: string
          ciphertext_next: string | null
          iv: string
          iv_next: string | null
          key_version: number | null
          name: string
          row_version: number | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          ciphertext: string
          ciphertext_next?: string | null
          iv: string
          iv_next?: string | null
          key_version?: number | null
          name: string
          row_version?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          ciphertext?: string
          ciphertext_next?: string | null
          iv?: string
          iv_next?: string | null
          key_version?: number | null
          name?: string
          row_version?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      lesson_progress: {
        Row: {
          completed_at: string
          course_id: string
          lesson_id: string
          user_id: string
        }
        Insert: {
          completed_at?: string
          course_id: string
          lesson_id: string
          user_id: string
        }
        Update: {
          completed_at?: string
          course_id?: string
          lesson_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_progress_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_progress_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_progress_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lessons: {
        Row: {
          attachment_url: string | null
          body: string
          course_id: string
          created_at: string
          drip_days: number
          duration_minutes: number | null
          id: string
          is_preview: boolean
          is_published: boolean
          lesson_type: string
          pass_percent: number
          section_id: string | null
          sort_order: number
          title: string
          updated_at: string
          video_url: string | null
        }
        Insert: {
          attachment_url?: string | null
          body?: string
          course_id: string
          created_at?: string
          drip_days?: number
          duration_minutes?: number | null
          id?: string
          is_preview?: boolean
          is_published?: boolean
          lesson_type?: string
          pass_percent?: number
          section_id?: string | null
          sort_order?: number
          title: string
          updated_at?: string
          video_url?: string | null
        }
        Update: {
          attachment_url?: string | null
          body?: string
          course_id?: string
          created_at?: string
          drip_days?: number
          duration_minutes?: number | null
          id?: string
          is_preview?: boolean
          is_published?: boolean
          lesson_type?: string
          pass_percent?: number
          section_id?: string | null
          sort_order?: number
          title?: string
          updated_at?: string
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lessons_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "course_sections"
            referencedColumns: ["id"]
          },
        ]
      }
      live_sessions: {
        Row: {
          course_id: string
          created_at: string
          created_by: string | null
          duration_minutes: number
          id: string
          join_url: string | null
          recording_url: string | null
          starts_at: string
          title: string
          updated_at: string
        }
        Insert: {
          course_id: string
          created_at?: string
          created_by?: string | null
          duration_minutes?: number
          id?: string
          join_url?: string | null
          recording_url?: string | null
          starts_at: string
          title: string
          updated_at?: string
        }
        Update: {
          course_id?: string
          created_at?: string
          created_by?: string | null
          duration_minutes?: number
          id?: string
          join_url?: string | null
          recording_url?: string | null
          starts_at?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "live_sessions_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      membership_plans: {
        Row: {
          created_at: string
          description: string
          id: string
          is_published: boolean
          name: string
          period: string
          price: number
          response_hours: number
          slug: string
          sort_order: number
          summary: string
          ticket_limit: number | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string
          id?: string
          is_published?: boolean
          name: string
          period?: string
          price?: number
          response_hours?: number
          slug: string
          sort_order?: number
          summary?: string
          ticket_limit?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          is_published?: boolean
          name?: string
          period?: string
          price?: number
          response_hours?: number
          slug?: string
          sort_order?: number
          summary?: string
          ticket_limit?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      memberships: {
        Row: {
          created_at: string
          expires_at: string
          granted_by: string | null
          id: string
          note: string
          plan_id: string
          source: string
          starts_at: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          expires_at: string
          granted_by?: string | null
          id?: string
          note?: string
          plan_id: string
          source?: string
          starts_at?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          granted_by?: string | null
          id?: string
          note?: string
          plan_id?: string
          source?: string
          starts_at?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memberships_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "membership_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      mentor_compensation_terms: {
        Row: {
          course_id: string
          created_at: string
          enabled: boolean
          hold_days: number
          mentor_id: string
          percentage: number
          settlement_days: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          course_id: string
          created_at?: string
          enabled?: boolean
          hold_days?: number
          mentor_id: string
          percentage?: number
          settlement_days?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          course_id?: string
          created_at?: string
          enabled?: boolean
          hold_days?: number
          mentor_id?: string
          percentage?: number
          settlement_days?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mentor_compensation_terms_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mentor_compensation_terms_mentor_id_fkey"
            columns: ["mentor_id"]
            isOneToOne: false
            referencedRelation: "mentors"
            referencedColumns: ["id"]
          },
        ]
      }
      mentor_earnings: {
        Row: {
          amount: number
          approved_at: string | null
          approved_by: string | null
          attempt_id: string
          course_id: string
          created_at: string
          currency: string
          eligible_at: string
          eligible_revenue: number
          event_type: string
          id: string
          mentor_id: string
          order_id: string
          percentage: number
          source_id: string | null
          updated_at: string
        }
        Insert: {
          amount: number
          approved_at?: string | null
          approved_by?: string | null
          attempt_id: string
          course_id: string
          created_at?: string
          currency?: string
          eligible_at: string
          eligible_revenue: number
          event_type: string
          id?: string
          mentor_id: string
          order_id: string
          percentage: number
          source_id?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          approved_at?: string | null
          approved_by?: string | null
          attempt_id?: string
          course_id?: string
          created_at?: string
          currency?: string
          eligible_at?: string
          eligible_revenue?: number
          event_type?: string
          id?: string
          mentor_id?: string
          order_id?: string
          percentage?: number
          source_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "mentor_earnings_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "payment_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mentor_earnings_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mentor_earnings_mentor_id_fkey"
            columns: ["mentor_id"]
            isOneToOne: false
            referencedRelation: "mentors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mentor_earnings_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mentor_earnings_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "mentor_earnings"
            referencedColumns: ["id"]
          },
        ]
      }
      mentor_payout_accounts: {
        Row: {
          account_name: string
          account_number: string
          bank_name: string
          created_at: string
          mentor_id: string
          method: string
          routing_number: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          account_name: string
          account_number: string
          bank_name?: string
          created_at?: string
          mentor_id: string
          method: string
          routing_number?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          account_name?: string
          account_number?: string
          bank_name?: string
          created_at?: string
          mentor_id?: string
          method?: string
          routing_number?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mentor_payout_accounts_mentor_id_fkey"
            columns: ["mentor_id"]
            isOneToOne: true
            referencedRelation: "mentors"
            referencedColumns: ["id"]
          },
        ]
      }
      mentor_payouts: {
        Row: {
          amount: number
          approved_at: string | null
          approved_by: string | null
          basis: string
          course_id: string | null
          created_at: string
          created_by: string | null
          id: string
          ledger_backed: boolean
          mentor_id: string
          note: string
          paid_at: string | null
          period_end: string
          period_start: string
          reference: string
          status: string
          updated_at: string
        }
        Insert: {
          amount: number
          approved_at?: string | null
          approved_by?: string | null
          basis?: string
          course_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          ledger_backed?: boolean
          mentor_id: string
          note?: string
          paid_at?: string | null
          period_end: string
          period_start: string
          reference?: string
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          approved_at?: string | null
          approved_by?: string | null
          basis?: string
          course_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          ledger_backed?: boolean
          mentor_id?: string
          note?: string
          paid_at?: string | null
          period_end?: string
          period_start?: string
          reference?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "mentor_payouts_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mentor_payouts_mentor_id_fkey"
            columns: ["mentor_id"]
            isOneToOne: false
            referencedRelation: "mentors"
            referencedColumns: ["id"]
          },
        ]
      }
      mentors: {
        Row: {
          bio: string
          created_at: string
          expertise: string
          headline: string
          id: string
          is_published: boolean
          name: string
          photo_url: string | null
          slug: string
          sort_order: number
          updated_at: string
          user_id: string | null
        }
        Insert: {
          bio?: string
          created_at?: string
          expertise?: string
          headline?: string
          id?: string
          is_published?: boolean
          name: string
          photo_url?: string | null
          slug: string
          sort_order?: number
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          bio?: string
          created_at?: string
          expertise?: string
          headline?: string
          id?: string
          is_published?: boolean
          name?: string
          photo_url?: string | null
          slug?: string
          sort_order?: number
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      message_outbox: {
        Row: {
          attempts: number
          body: string
          channel: string
          created_at: string
          event_key: string
          id: string
          last_error: string | null
          next_attempt_at: string
          provider: string | null
          provider_ref: string | null
          recipient: string
          sent_at: string | null
          status: string
          subject: string
          template_key: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          attempts?: number
          body: string
          channel: string
          created_at?: string
          event_key: string
          id?: string
          last_error?: string | null
          next_attempt_at?: string
          provider?: string | null
          provider_ref?: string | null
          recipient: string
          sent_at?: string | null
          status?: string
          subject?: string
          template_key: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          attempts?: number
          body?: string
          channel?: string
          created_at?: string
          event_key?: string
          id?: string
          last_error?: string | null
          next_attempt_at?: string
          provider?: string | null
          provider_ref?: string | null
          recipient?: string
          sent_at?: string | null
          status?: string
          subject?: string
          template_key?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "message_outbox_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      message_templates: {
        Row: {
          body: string
          channel: string
          created_at: string
          is_active: boolean
          key: string
          name: string
          subject: string
          updated_at: string
        }
        Insert: {
          body: string
          channel: string
          created_at?: string
          is_active?: boolean
          key: string
          name: string
          subject?: string
          updated_at?: string
        }
        Update: {
          body?: string
          channel?: string
          created_at?: string
          is_active?: boolean
          key?: string
          name?: string
          subject?: string
          updated_at?: string
        }
        Relationships: []
      }
      nav_items: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          label: string
          location: string
          sort_order: number
          updated_at: string
          url: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          label: string
          location: string
          sort_order?: number
          updated_at?: string
          url: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          label?: string
          location?: string
          sort_order?: number
          updated_at?: string
          url?: string
        }
        Relationships: []
      }
      orders: {
        Row: {
          amount: number
          course_id: string | null
          created_at: string
          currency: string
          gateway: string
          id: string
          item_title: string
          order_number: string
          paid_at: string | null
          plan_id: string | null
          refunded_at: string | null
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          amount: number
          course_id?: string | null
          created_at?: string
          currency?: string
          gateway: string
          id?: string
          item_title: string
          order_number: string
          paid_at?: string | null
          plan_id?: string | null
          refunded_at?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          course_id?: string | null
          created_at?: string
          currency?: string
          gateway?: string
          id?: string
          item_title?: string
          order_number?: string
          paid_at?: string | null
          plan_id?: string | null
          refunded_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "membership_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      page_versions: {
        Row: {
          changed_by: string | null
          created_at: string
          id: string
          page_id: string
          snapshot: Json
          version: number
        }
        Insert: {
          changed_by?: string | null
          created_at?: string
          id?: string
          page_id: string
          snapshot: Json
          version: number
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          id?: string
          page_id?: string
          snapshot?: Json
          version?: number
        }
        Relationships: []
      }
      pages: {
        Row: {
          about_content: Json | null
          body: string
          created_at: string
          effective_date: string | null
          id: string
          og_image_url: string | null
          published_at: string | null
          seo_description: string
          seo_title: string
          slug: string
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          about_content?: Json | null
          body?: string
          created_at?: string
          effective_date?: string | null
          id?: string
          og_image_url?: string | null
          published_at?: string | null
          seo_description?: string
          seo_title?: string
          slug: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          about_content?: Json | null
          body?: string
          created_at?: string
          effective_date?: string | null
          id?: string
          og_image_url?: string | null
          published_at?: string | null
          seo_description?: string
          seo_title?: string
          slug?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      payment_attempts: {
        Row: {
          amount: number
          created_at: string
          gateway: string
          gateway_payment_id: string | null
          id: string
          invoice_number: string
          order_id: string
          raw: Json
          status: string
          trx_id: string | null
          updated_at: string
          verified_at: string | null
        }
        Insert: {
          amount: number
          created_at?: string
          gateway: string
          gateway_payment_id?: string | null
          id?: string
          invoice_number: string
          order_id: string
          raw?: Json
          status?: string
          trx_id?: string | null
          updated_at?: string
          verified_at?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          gateway?: string
          gateway_payment_id?: string | null
          id?: string
          invoice_number?: string
          order_id?: string
          raw?: Json
          status?: string
          trx_id?: string | null
          updated_at?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_attempts_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      permissions: {
        Row: {
          description: string
          key: string
          module: string
        }
        Insert: {
          description?: string
          key: string
          module: string
        }
        Update: {
          description?: string
          key?: string
          module?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string | null
          full_name: string
          id: string
          phone: string | null
          status: string
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string
          id: string
          phone?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          phone?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      quiz_attempts: {
        Row: {
          answers: Json
          course_id: string
          created_at: string
          id: string
          lesson_id: string
          passed: boolean
          score: number
          total: number
          user_id: string
        }
        Insert: {
          answers?: Json
          course_id: string
          created_at?: string
          id?: string
          lesson_id: string
          passed: boolean
          score: number
          total: number
          user_id: string
        }
        Update: {
          answers?: Json
          course_id?: string
          created_at?: string
          id?: string
          lesson_id?: string
          passed?: boolean
          score?: number
          total?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_attempts_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quiz_attempts_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quiz_attempts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_questions: {
        Row: {
          correct_index: number
          created_at: string
          id: string
          lesson_id: string
          options: Json
          question: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          correct_index?: number
          created_at?: string
          id?: string
          lesson_id: string
          options?: Json
          question: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          correct_index?: number
          created_at?: string
          id?: string
          lesson_id?: string
          options?: Json
          question?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_questions_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      redirects: {
        Row: {
          created_at: string
          from_path: string
          id: string
          to_path: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          from_path: string
          id?: string
          to_path: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          from_path?: string
          id?: string
          to_path?: string
          updated_at?: string
        }
        Relationships: []
      }
      refund_requests: {
        Row: {
          created_at: string
          id: string
          order_id: string
          reason: string
          refund_trx_id: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          staff_note: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          order_id: string
          reason: string
          refund_trx_id?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          staff_note?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          order_id?: string
          reason?: string
          refund_trx_id?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          staff_note?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "refund_requests_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "refund_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          permission_key: string
          role_id: string
        }
        Insert: {
          permission_key: string
          role_id: string
        }
        Update: {
          permission_key?: string
          role_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_key_fkey"
            columns: ["permission_key"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "role_permissions_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_system: boolean
          key: string
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_system?: boolean
          key: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_system?: boolean
          key?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      site_settings: {
        Row: {
          address: string | null
          contact_email: string | null
          contact_page: Json
          contact_phone: string | null
          created_at: string
          favicon_url: string | null
          footer_text: string
          id: number
          logo_url: string | null
          admin_logo_url: string | null
          student_logo_url: string | null
          site_name: string
          social_links: Json
          tagline: string
          theme_settings: Json
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          address?: string | null
          contact_email?: string | null
          contact_page?: Json
          contact_phone?: string | null
          created_at?: string
          favicon_url?: string | null
          footer_text?: string
          id?: number
          logo_url?: string | null
          admin_logo_url?: string | null
          student_logo_url?: string | null
          site_name?: string
          social_links?: Json
          tagline?: string
          theme_settings?: Json
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          address?: string | null
          contact_email?: string | null
          contact_page?: Json
          contact_phone?: string | null
          created_at?: string
          favicon_url?: string | null
          footer_text?: string
          id?: number
          logo_url?: string | null
          admin_logo_url?: string | null
          student_logo_url?: string | null
          site_name?: string
          social_links?: Json
          tagline?: string
          theme_settings?: Json
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      student_message_reads: {
        Row: {
          seen_at: string
          user_id: string
        }
        Insert: {
          seen_at?: string
          user_id: string
        }
        Update: {
          seen_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_message_reads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      support_abuse_windows: {
        Row: {
          created_at: string
          hits: number
          key_hash: string
          updated_at: string
          window_start: string
        }
        Insert: {
          created_at?: string
          hits?: number
          key_hash: string
          updated_at?: string
          window_start?: string
        }
        Update: {
          created_at?: string
          hits?: number
          key_hash?: string
          updated_at?: string
          window_start?: string
        }
        Relationships: []
      }
      support_contact_events: {
        Row: {
          action: string
          consent_id: string | null
          created_at: string
          event_id: string
          region: string
          updated_at: string
          visitor_hash: string
        }
        Insert: {
          action: string
          consent_id?: string | null
          created_at?: string
          event_id: string
          region: string
          updated_at?: string
          visitor_hash: string
        }
        Update: {
          action?: string
          consent_id?: string | null
          created_at?: string
          event_id?: string
          region?: string
          updated_at?: string
          visitor_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_contact_events_consent_id_fkey"
            columns: ["consent_id"]
            isOneToOne: false
            referencedRelation: "visitor_consent"
            referencedColumns: ["id"]
          },
        ]
      }
      support_guest_access: {
        Row: {
          created_at: string
          expires_at: string
          recovery_hash: string
          revoked_at: string | null
          ticket_id: string
          token_hash: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          expires_at: string
          recovery_hash: string
          revoked_at?: string | null
          ticket_id: string
          token_hash: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          recovery_hash?: string
          revoked_at?: string | null
          ticket_id?: string
          token_hash?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_guest_access_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: true
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_presence: {
        Row: {
          available: boolean
          created_at: string
          heartbeat_at: string
          updated_at: string
          user_id: string
        }
        Insert: {
          available?: boolean
          created_at?: string
          heartbeat_at?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          available?: boolean
          created_at?: string
          heartbeat_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_presence_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      support_saved_replies: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          id: string
          title: string
          updated_at: string
        }
        Insert: {
          body: string
          created_at?: string
          created_by?: string | null
          id?: string
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          id?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      support_settings: {
        Row: {
          created_at: string
          enabled: boolean
          ga4_delivery: string
          id: number
          updated_at: string
          whatsapp_message: string
          whatsapp_number: string
        }
        Insert: {
          created_at?: string
          enabled?: boolean
          ga4_delivery?: string
          id?: number
          updated_at?: string
          whatsapp_message?: string
          whatsapp_number?: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          ga4_delivery?: string
          id?: number
          updated_at?: string
          whatsapp_message?: string
          whatsapp_number?: string
        }
        Relationships: []
      }
      support_tickets: {
        Row: {
          assigned_to: string | null
          category: string
          created_at: string
          customer_seen_at: string | null
          due_at: string | null
          email_notifications: boolean
          first_response_at: string | null
          guest_email: string | null
          guest_name: string
          id: string
          intake: string
          last_activity_at: string
          membership_id: string | null
          priority: string
          staff_seen_at: string | null
          status: string
          subject: string
          ticket_number: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          assigned_to?: string | null
          category?: string
          created_at?: string
          customer_seen_at?: string | null
          due_at?: string | null
          email_notifications?: boolean
          first_response_at?: string | null
          guest_email?: string | null
          guest_name?: string
          id?: string
          intake?: string
          last_activity_at?: string
          membership_id?: string | null
          priority?: string
          staff_seen_at?: string | null
          status?: string
          subject: string
          ticket_number: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          assigned_to?: string | null
          category?: string
          created_at?: string
          customer_seen_at?: string | null
          due_at?: string | null
          email_notifications?: boolean
          first_response_at?: string | null
          guest_email?: string | null
          guest_name?: string
          id?: string
          intake?: string
          last_activity_at?: string
          membership_id?: string | null
          priority?: string
          staff_seen_at?: string | null
          status?: string
          subject?: string
          ticket_number?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "support_tickets_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      testimonials: {
        Row: {
          course_name: string
          created_at: string
          id: string
          is_featured: boolean
          is_published: boolean
          kind: string
          name: string
          photo_url: string | null
          quote: string
          sort_order: number
          thumbnail_url: string | null
          updated_at: string
          video_url: string | null
        }
        Insert: {
          course_name?: string
          created_at?: string
          id?: string
          is_featured?: boolean
          is_published?: boolean
          kind?: string
          name: string
          photo_url?: string | null
          quote?: string
          sort_order?: number
          thumbnail_url?: string | null
          updated_at?: string
          video_url?: string | null
        }
        Update: {
          course_name?: string
          created_at?: string
          id?: string
          is_featured?: boolean
          is_published?: boolean
          kind?: string
          name?: string
          photo_url?: string | null
          quote?: string
          sort_order?: number
          thumbnail_url?: string | null
          updated_at?: string
          video_url?: string | null
        }
        Relationships: []
      }
      ticket_messages: {
        Row: {
          author_id: string | null
          body: string
          client_message_id: string | null
          created_at: string
          id: string
          is_internal: boolean
          is_staff: boolean
          ticket_id: string
        }
        Insert: {
          author_id?: string | null
          body: string
          client_message_id?: string | null
          created_at?: string
          id?: string
          is_internal?: boolean
          is_staff?: boolean
          ticket_id: string
        }
        Update: {
          author_id?: string | null
          body?: string
          client_message_id?: string | null
          created_at?: string
          id?: string
          is_internal?: boolean
          is_staff?: boolean
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ticket_messages_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_messages_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      tracking_events: {
        Row: {
          created_at: string
          destination: string
          detail: string
          event_id: string
          event_name: string
          id: number
          status: string
        }
        Insert: {
          created_at?: string
          destination: string
          detail?: string
          event_id: string
          event_name: string
          id?: never
          status: string
        }
        Update: {
          created_at?: string
          destination?: string
          detail?: string
          event_id?: string
          event_name?: string
          id?: never
          status?: string
        }
        Relationships: []
      }
      tracking_settings: {
        Row: {
          enabled: boolean
          ga4_id: string | null
          google_ads_id: string | null
          google_ads_label: string | null
          gtm_id: string | null
          id: number
          meta_pixel_id: string | null
          meta_test_event_code: string | null
          require_consent: boolean
          tiktok_pixel_id: string | null
          clarity_id: string | null
          updated_at: string
        }
        Insert: {
          enabled?: boolean
          ga4_id?: string | null
          google_ads_id?: string | null
          google_ads_label?: string | null
          gtm_id?: string | null
          id?: number
          meta_pixel_id?: string | null
          meta_test_event_code?: string | null
          require_consent?: boolean
          tiktok_pixel_id?: string | null
          clarity_id?: string | null
          updated_at?: string
        }
        Update: {
          enabled?: boolean
          ga4_id?: string | null
          google_ads_id?: string | null
          google_ads_label?: string | null
          gtm_id?: string | null
          id?: number
          meta_pixel_id?: string | null
          meta_test_event_code?: string | null
          require_consent?: boolean
          tiktok_pixel_id?: string | null
          clarity_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          assigned_by: string | null
          created_at: string
          id: string
          role_id: string
          user_id: string
        }
        Insert: {
          assigned_by?: string | null
          created_at?: string
          id?: string
          role_id: string
          user_id: string
        }
        Update: {
          assigned_by?: string | null
          created_at?: string
          id?: string
          role_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      visitor_consent: {
        Row: {
          advertising: boolean
          analytics: boolean
          created_at: string
          id: string
          notice_version: string
          region: string
          updated_at: string
          visitor_hash: string
        }
        Insert: {
          advertising: boolean
          analytics: boolean
          created_at?: string
          id?: string
          notice_version: string
          region: string
          updated_at?: string
          visitor_hash: string
        }
        Update: {
          advertising?: boolean
          analytics?: boolean
          created_at?: string
          id?: string
          notice_version?: string
          region?: string
          updated_at?: string
          visitor_hash?: string
        }
        Relationships: []
      }
      wishlist_items: {
        Row: {
          course_id: string
          created_at: string
          user_id: string
        }
        Insert: {
          course_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          course_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wishlist_items_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wishlist_items_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      account_access_type: { Args: { _user_id: string }; Returns: string }
      admin_dashboard_stats: {
        Args: { _end: string; _start: string }
        Returns: Json
      }
      admin_students: {
        Args: {
          _limit: number
          _offset: number
          _search: string
          _segment: string
        }
        Returns: {
          active_courses: number
          created_at: string
          email: string
          enrolled: boolean
          full_name: string
          id: string
          phone: string
          status: string
          total_count: number
        }[]
      }
      approve_mentor_earnings: {
        Args: { _actor: string; _mentor: string }
        Returns: number
      }
      can_teach: {
        Args: { _course_id: string; _permission: string; _user_id: string }
        Returns: boolean
      }
      change_account_role:
        | {
            Args: { _grant: boolean; _role_key: string; _user_id: string }
            Returns: Json
          }
        | {
            Args: {
              _actor_id: string
              _grant: boolean
              _role_key: string
              _user_id: string
            }
            Returns: Json
          }
      complete_confirmed_refund: {
        Args: {
          _actor: string
          _note: string
          _reference: string
          _request: string
        }
        Returns: Json
      }
      course_outline: {
        Args: { _course_id: string }
        Returns: {
          duration_minutes: number
          is_preview: boolean
          lesson_id: string
          lesson_order: number
          lesson_title: string
          lesson_type: string
          section_id: string
          section_order: number
          section_title: string
        }[]
      }
      create_mentor_settlement: {
        Args: {
          _actor: string
          _amount: number
          _basis: string
          _course?: string
          _end: string
          _mentor: string
          _note: string
          _start: string
        }
        Returns: Json
      }
      duplicate_course_builder: { Args: { _id: string }; Returns: Json }
      finalize_payment: {
        Args: {
          _amount: number
          _attempt_id: string
          _raw: Json
          _trx_id: string
        }
        Returns: string
      }
      has_active_enrollment: { Args: { _user_id: string }; Returns: boolean }
      has_permission: {
        Args: { _permission: string; _user_id: string }
        Returns: boolean
      }
      has_role: {
        Args: { _role_key: string; _user_id: string }
        Returns: boolean
      }
      is_enrolled: {
        Args: { _course_id: string; _user_id: string }
        Returns: boolean
      }
      is_student_only: { Args: { _user_id: string }; Returns: boolean }
      my_permissions: {
        Args: never
        Returns: {
          permission_key: string
        }[]
      }
      my_roles: {
        Args: never
        Returns: {
          role_key: string
        }[]
      }
      order_gateway_verified: { Args: { _order: string }; Returns: boolean }
      period_interval: { Args: { _period: string }; Returns: string }
      prepare_student_deletion: { Args: { _user: string }; Returns: Json }
      public_lesson_preview: {
        Args: { _course_slug: string; _lesson_id: string }
        Returns: {
          body: string
          id: string
          lesson_type: string
          title: string
          video_url: string
        }[]
      }
      publish_due_courses: { Args: never; Returns: undefined }
      resolve_public_redirect: { Args: { _path: string }; Returns: string }
      safe_redirect_path: { Args: { _path: string }; Returns: boolean }
      save_compensation_terms: {
        Args: {
          _actor: string
          _course: string
          _enabled: boolean
          _hold: number
          _mentor: string
          _percentage: number
          _schedule: number
        }
        Returns: Json
      }
      save_course_builder: {
        Args: { _id: string; _mentors: string[]; _values: Json }
        Returns: Json
      }
      set_course_home_pin: {
        Args: { _id: string; _pinned: boolean; _position: number }
        Returns: {
          access_days: number | null
          audience: string
          category_id: string | null
          cover_url: string | null
          created_at: string
          delivery: string
          description: string
          duration_text: string
          home_order: number
          id: string
          is_featured: boolean
          level: string
          offer_ends_at: string | null
          offer_label: string
          outcomes: string
          preview_video_url: string | null
          price: number
          published_at: string | null
          requirements: string
          sale_price: number | null
          scheduled_at: string | null
          seo_description: string
          seo_title: string
          slug: string
          status: string
          subtitle: string
          tags: string[]
          title: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "courses"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      store_contact_inquiry: {
        Args: {
          _category: string
          _email: string
          _message: string
          _name: string
          _phone: string
        }
        Returns: {
          category: string
          created_at: string
          email: string
          id: string
          message: string
          name: string
          phone: string
          status: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "contact_messages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      support_guest_recover: {
        Args: { _newrecovery: string; _newtoken: string; _recovery: string }
        Returns: string
      }
      support_guest_send: {
        Args: { _body: string; _message: string; _token: string }
        Returns: string
      }
      support_guest_start: {
        Args: {
          _body: string
          _email: string
          _message: string
          _name: string
          _recovery: string
          _token: string
        }
        Returns: string
      }
      support_rate_limit: {
        Args: { _key: string; _limit: number; _seconds: number }
        Returns: boolean
      }
      support_student_send: {
        Args: { _body: string; _message: string; _user: string }
        Returns: string
      }
      transition_mentor_settlement: {
        Args: {
          _actor: string
          _id: string
          _reference: string
          _status: string
        }
        Returns: Json
      }
      verify_certificate: {
        Args: { _code: string }
        Returns: {
          code: string
          course_title: string
          issued_at: string
          revoked: boolean
          student_name: string
        }[]
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
