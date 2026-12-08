export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type UserRole = "owner" | "admin" | "coach" | "parent";
export type GenderType = "male" | "female";
export type PoolCourseType = "lcm_50m" | "scm_25m" | "pool_20m";
export type SessionTimeType = "pagi" | "sore";
export type TrainingCategoryType = "pool" | "dryland";
export type AttendanceStatusType = "present" | "late" | "sick" | "permit" | "absent";
export type StrokeType =
  | "freestyle"
  | "breaststroke"
  | "backstroke"
  | "butterfly"
  | "individual_medley";
export type RecordSourceType = "time_trial" | "official_meet";
export type TrialResultStatusType = "valid" | "dq" | "dnf" | "dns";
export type ReportStatusType = "draft" | "published";

export interface SplitItem {
  distance_m: number;
  cumulative_ms: number;
  lap_ms: number;
}

export interface RaceMechanicsScores {
  start_underwater: 1 | 2 | 3 | 4 | 5;
  stroke_efficiency_dps: 1 | 2 | 3 | 4 | 5;
  tempo_stroke_rate: 1 | 2 | 3 | 4 | 5;
  turn_push_off: 1 | 2 | 3 | 4 | 5;
  pacing_finish: 1 | 2 | 3 | 4 | 5;
}

export interface StrokeMasteryScores {
  butterfly: 1 | 2 | 3 | 4 | 5;
  backstroke: 1 | 2 | 3 | 4 | 5;
  breaststroke: 1 | 2 | 3 | 4 | 5;
  freestyle: 1 | 2 | 3 | 4 | 5;
}

export interface PhysicalMentalScores {
  aerobic_endurance: 1 | 2 | 3 | 4 | 5;
  sprint_anaerobic_power: 1 | 2 | 3 | 4 | 5;
  dryland_core_strength: 1 | 2 | 3 | 4 | 5;
  race_mentality: 1 | 2 | 3 | 4 | 5;
  discipline_coachability: 1 | 2 | 3 | 4 | 5;
}

export type Database = {
  public: {
    Tables: {
      branches: {
        Row: {
          id: string;
          name: string;
          is_active: boolean;
          has_pool_20m: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          is_active?: boolean;
          has_pool_20m?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          is_active?: boolean;
          has_pool_20m?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      branch_semester_settings: {
        Row: {
          branch_id: string;
          semester_id: string;
          attendance_enabled: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          branch_id: string;
          semester_id: string;
          attendance_enabled?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          branch_id?: string;
          semester_id?: string;
          attendance_enabled?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          id: string;
          full_name: string;
          role: UserRole;
          phone: string | null;
          avatar_url: string | null;
          must_change_password: boolean;
          is_active: boolean;
          branch_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name: string;
          role?: UserRole;
          phone?: string | null;
          avatar_url?: string | null;
          must_change_password?: boolean;
          is_active?: boolean;
          branch_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string;
          role?: UserRole;
          phone?: string | null;
          avatar_url?: string | null;
          must_change_password?: boolean;
          is_active?: boolean;
          branch_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      semesters: {
        Row: {
          id: string;
          name: string;
          academic_year: number;
          start_date: string;
          end_date: string;
          is_active: boolean;
          is_report_open: boolean;
          show_report_identity: boolean;
          head_coach_name: string | null;
          club_leader_name: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          academic_year: number;
          start_date: string;
          end_date: string;
          is_active?: boolean;
          is_report_open?: boolean;
          show_report_identity?: boolean;
          head_coach_name?: string | null;
          club_leader_name?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          academic_year?: number;
          start_date?: string;
          end_date?: string;
          is_active?: boolean;
          is_report_open?: boolean;
          show_report_identity?: boolean;
          head_coach_name?: string | null;
          club_leader_name?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      athletes: {
        Row: {
          id: string;
          full_name: string;
          nickname: string | null;
          birth_date: string;
          gender: GenderType;
          nisn_or_member_id: string | null;
          main_stroke: string | null;
          squad_level: string;
          join_date: string;
          avatar_url: string | null;
          birth_place: string | null;
          photo_path: string | null;
          is_active: boolean;
          branch_id: string;
          coach_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          full_name: string;
          nickname?: string | null;
          birth_date: string;
          gender: GenderType;
          nisn_or_member_id?: string | null;
          main_stroke?: string | null;
          squad_level?: string;
          join_date?: string;
          avatar_url?: string | null;
          birth_place?: string | null;
          photo_path?: string | null;
          is_active?: boolean;
          branch_id: string;
          coach_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string;
          nickname?: string | null;
          birth_date?: string;
          gender?: GenderType;
          nisn_or_member_id?: string | null;
          main_stroke?: string | null;
          squad_level?: string;
          join_date?: string;
          avatar_url?: string | null;
          birth_place?: string | null;
          photo_path?: string | null;
          is_active?: boolean;
          branch_id?: string;
          coach_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      parent_athletes: {
        Row: {
          id: string;
          parent_id: string;
          athlete_id: string;
          relationship: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          parent_id: string;
          athlete_id: string;
          relationship?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          parent_id?: string;
          athlete_id?: string;
          relationship?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      swim_events: {
        Row: {
          id: string;
          distance_m: number;
          stroke: StrokeType;
          display_name: string;
          sort_order: number;
        };
        Insert: {
          id?: string;
          distance_m: number;
          stroke: StrokeType;
          display_name: string;
          sort_order?: number;
        };
        Update: {
          id?: string;
          distance_m?: number;
          stroke?: StrokeType;
          display_name?: string;
          sort_order?: number;
        };
        Relationships: [];
      };
      training_sessions: {
        Row: {
          id: string;
          semester_id: string;
          branch_id: string;
          coach_id: string | null;
          session_date: string;
          session_time: SessionTimeType;
          category: TrainingCategoryType;
          topic_notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          semester_id: string;
          branch_id: string;
          coach_id?: string | null;
          session_date?: string;
          session_time: SessionTimeType;
          category?: TrainingCategoryType;
          topic_notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          semester_id?: string;
          branch_id?: string;
          coach_id?: string | null;
          session_date?: string;
          session_time?: SessionTimeType;
          category?: TrainingCategoryType;
          topic_notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      attendances: {
        Row: {
          id: string;
          session_id: string;
          athlete_id: string;
          status: AttendanceStatusType;
          notes: string | null;
          recorded_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          session_id: string;
          athlete_id: string;
          status?: AttendanceStatusType;
          notes?: string | null;
          recorded_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          session_id?: string;
          athlete_id?: string;
          status?: AttendanceStatusType;
          notes?: string | null;
          recorded_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      semester_targets: {
        Row: {
          id: string;
          semester_id: string;
          athlete_id: string;
          swim_event_id: string;
          pool_course: PoolCourseType;
          initial_time_ms: number;
          target_time_ms: number;
          competition_limit_ms: number | null;
          best_time_ms: number | null;
          best_time_source: RecordSourceType | null;
          best_time_event_name: string | null;
          best_time_date: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          semester_id: string;
          athlete_id: string;
          swim_event_id: string;
          pool_course?: PoolCourseType;
          initial_time_ms: number;
          target_time_ms: number;
          competition_limit_ms?: number | null;
          best_time_ms?: number | null;
          best_time_source?: RecordSourceType | null;
          best_time_event_name?: string | null;
          best_time_date?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          semester_id?: string;
          athlete_id?: string;
          swim_event_id?: string;
          pool_course?: PoolCourseType;
          initial_time_ms?: number;
          target_time_ms?: number;
          competition_limit_ms?: number | null;
          best_time_ms?: number | null;
          best_time_source?: RecordSourceType | null;
          best_time_event_name?: string | null;
          best_time_date?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      time_trials: {
        Row: {
          id: string;
          target_id: string | null;
          semester_id: string;
          athlete_id: string;
          swim_event_id: string;
          pool_course: PoolCourseType;
          recorded_date: string;
          result_status: TrialResultStatusType;
          result_time_ms: number | null;
          dq_or_status_reason: string | null;
          splits_json: Json;
          source: RecordSourceType;
          event_name: string;
          notes: string | null;
          coach_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          target_id?: string | null;
          semester_id: string;
          athlete_id: string;
          swim_event_id: string;
          pool_course?: PoolCourseType;
          recorded_date?: string;
          result_status?: TrialResultStatusType;
          result_time_ms?: number | null;
          dq_or_status_reason?: string | null;
          splits_json?: Json;
          source?: RecordSourceType;
          event_name?: string;
          notes?: string | null;
          coach_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          target_id?: string | null;
          semester_id?: string;
          athlete_id?: string;
          swim_event_id?: string;
          pool_course?: PoolCourseType;
          recorded_date?: string;
          result_status?: TrialResultStatusType;
          result_time_ms?: number | null;
          dq_or_status_reason?: string | null;
          splits_json?: Json;
          source?: RecordSourceType;
          event_name?: string;
          notes?: string | null;
          coach_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      semester_reports: {
        Row: {
          id: string;
          semester_id: string;
          athlete_id: string;
          coach_id: string | null;
          branch_id: string | null;
          evaluator_name: string | null;
          age_group_ku: string;
          height_cm: number | null;
          weight_kg: number | null;
          arm_span_cm: number | null;
          pool_total_sessions: number;
          pool_present_count: number;
          dryland_total_sessions: number;
          dryland_present_count: number;
          sick_count: number;
          permit_count: number;
          late_count: number;
          absent_count: number;
          commitment_percentage: number;
          race_mechanics_scores: Json;
          stroke_mastery_scores: Json;
          physical_mental_scores: Json;
          coach_evaluation_notes: string | null;
          next_semester_focus: string | null;
          focus_events_projection: string | null;
          competition_readiness_status: string | null;
          status: ReportStatusType;
          published_at: string | null;
          published_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          semester_id: string;
          athlete_id: string;
          coach_id?: string | null;
          branch_id?: string | null;
          evaluator_name?: string | null;
          age_group_ku: string;
          height_cm?: number | null;
          weight_kg?: number | null;
          arm_span_cm?: number | null;
          pool_total_sessions?: number;
          pool_present_count?: number;
          dryland_total_sessions?: number;
          dryland_present_count?: number;
          sick_count?: number;
          permit_count?: number;
          late_count?: number;
          absent_count?: number;
          commitment_percentage?: number;
          race_mechanics_scores?: Json;
          stroke_mastery_scores?: Json;
          physical_mental_scores?: Json;
          coach_evaluation_notes?: string | null;
          next_semester_focus?: string | null;
          focus_events_projection?: string | null;
          competition_readiness_status?: string | null;
          status?: ReportStatusType;
          published_at?: string | null;
          published_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          semester_id?: string;
          athlete_id?: string;
          coach_id?: string | null;
          branch_id?: string | null;
          evaluator_name?: string | null;
          age_group_ku?: string;
          height_cm?: number | null;
          weight_kg?: number | null;
          arm_span_cm?: number | null;
          pool_total_sessions?: number;
          pool_present_count?: number;
          dryland_total_sessions?: number;
          dryland_present_count?: number;
          sick_count?: number;
          permit_count?: number;
          late_count?: number;
          absent_count?: number;
          commitment_percentage?: number;
          race_mechanics_scores?: Json;
          stroke_mastery_scores?: Json;
          physical_mental_scores?: Json;
          coach_evaluation_notes?: string | null;
          next_semester_focus?: string | null;
          focus_events_projection?: string | null;
          competition_readiness_status?: string | null;
          status?: ReportStatusType;
          published_at?: string | null;
          published_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      calculate_ku_group: {
        Args: { p_birth_date: string; p_ref_year?: number };
        Returns: string;
      };
      get_all_time_pb_ms: {
        Args: {
          p_athlete_id: string;
          p_swim_event_id: string;
          p_pool_course: PoolCourseType;
          p_exclude_semester_id?: string | null;
        };
        Returns: number | null;
      };
      get_semester_attendance_summaries: {
        Args: { p_semester_id: string };
        Returns: {
          athlete_id: string;
          pool_total_sessions: number;
          pool_present_count: number;
          dryland_total_sessions: number;
          dryland_present_count: number;
          sick_count: number;
          permit_count: number;
          late_count: number;
          absent_count: number;
          unrecorded_count: number;
          commitment_percentage: number;
        }[];
      };
      set_active_semester: {
        Args: { p_semester_id: string };
        Returns: undefined;
      };
      get_athlete_attendance_summary: {
        Args: { p_semester_id: string; p_athlete_id: string };
        Returns: {
          pool_total_sessions: number;
          pool_present_count: number;
          dryland_total_sessions: number;
          dryland_present_count: number;
          sick_count: number;
          permit_count: number;
          late_count: number;
          absent_count: number;
          commitment_percentage: number;
        }[];
      };
      get_my_role: {
        Args: Record<string, never>;
        Returns: UserRole | null;
      };
      get_my_branch_id: {
        Args: Record<string, never>;
        Returns: string | null;
      };
      is_in_my_branch: {
        Args: { p_athlete_id: string };
        Returns: boolean;
      };
      is_coach_of: {
        Args: { p_athlete_id: string };
        Returns: boolean;
      };
      is_parent_of: {
        Args: { p_athlete_id: string };
        Returns: boolean;
      };
      is_semester_report_open: {
        Args: { p_semester_id: string };
        Returns: boolean;
      };
    };
    Enums: {
      user_role: UserRole;
      gender_type: GenderType;
      pool_course_type: PoolCourseType;
      session_time_type: SessionTimeType;
      training_category_type: TrainingCategoryType;
      attendance_status_type: AttendanceStatusType;
      stroke_type: StrokeType;
      record_source_type: RecordSourceType;
      trial_result_status_type: TrialResultStatusType;
      report_status_type: ReportStatusType;
    };
    CompositeTypes: Record<string, never>;
  };
}
