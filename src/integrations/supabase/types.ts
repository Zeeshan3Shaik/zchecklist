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
      checklists: {
        Row: {
          category: string
          checklist_date: string
          completed_at: string | null
          created_at: string
          id: string
          labels: NonNullable<Json>
          member_count: number
          name: string
          statuses: string
          updated_at: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          category: string
          checklist_date: string
          completed_at?: string | null
          created_at?: string
          id?: string
          labels?: NonNullable<Json>
          member_count: number
          name: string
          statuses: string
          updated_at?: string
          user_id?: string
          version?: number
        }
        Update: {
          category?: string
          checklist_date?: string
          completed_at?: string | null
          created_at?: string
          id?: string
          labels?: NonNullable<Json>
          member_count?: number
          name?: string
          statuses?: string
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: []
      }
      email_change_requests: {
        Row: {
          attempts: number
          pending_email: string
          sent_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          pending_email: string
          sent_at?: string
          user_id: string
        }
        Update: {
          attempts?: number
          pending_email?: string
          sent_at?: string
          user_id?: string
        }
        Relationships: []
      }
      frameworks: {
        Row: {
          created_at: string
          id: string
          labels: NonNullable<Json>
          member_count: number
          name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          labels?: NonNullable<Json>
          member_count: number
          name: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          labels?: NonNullable<Json>
          member_count?: number
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      group_calendar_days: {
        Row: {
          calendar_date: string
          group_id: string
          id: string
          is_holiday: boolean
          sunday_override: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          calendar_date: string
          group_id: string
          id?: string
          is_holiday?: boolean
          sunday_override?: boolean
          updated_at?: string
          user_id?: string
        }
        Update: {
          calendar_date?: string
          group_id?: string
          id?: string
          is_holiday?: boolean
          sunday_override?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_calendar_days_group_owner_fkey"
            columns: ["group_id", "user_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      group_checklist_members: {
        Row: {
          checklist_id: string
          group_id: string
          group_member_id: string
          id: string
          member_label: string
          member_number: number
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          checklist_id: string
          group_id: string
          group_member_id: string
          id?: string
          member_label?: string
          member_number: number
          status?: string
          user_id?: string
        }
        Update: {
          checklist_id?: string
          group_id?: string
          group_member_id?: string
          id?: string
          member_label?: string
          member_number?: number
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_checklist_members_checklist_fkey"
            columns: ["checklist_id", "group_id", "user_id"]
            isOneToOne: false
            referencedRelation: "group_checklists"
            referencedColumns: ["id", "group_id", "user_id"]
          },
          {
            foreignKeyName: "group_checklist_members_group_person_fkey"
            columns: ["group_member_id", "group_id", "user_id"]
            isOneToOne: false
            referencedRelation: "group_members"
            referencedColumns: ["id", "group_id", "user_id"]
          },
        ]
      }
      group_checklists: {
        Row: {
          category: string
          checklist_date: string
          created_at: string
          group_id: string
          id: string
          name: string
          updated_at: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          category: string
          checklist_date: string
          created_at?: string
          group_id: string
          id?: string
          name: string
          updated_at?: string
          user_id?: string
          version?: number
        }
        Update: {
          category?: string
          checklist_date?: string
          created_at?: string
          group_id?: string
          id?: string
          name?: string
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "group_checklists_group_owner_fkey"
            columns: ["group_id", "user_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      group_members: {
        Row: {
          active_from: string
          active_to: string | null
          created_at: string
          group_id: string
          id: string
          label: string
          member_number: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active_from?: string
          active_to?: string | null
          created_at?: string
          group_id: string
          id?: string
          label?: string
          member_number: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          active_from?: string
          active_to?: string | null
          created_at?: string
          group_id?: string
          id?: string
          label?: string
          member_number?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_members_group_owner_fkey"
            columns: ["group_id", "user_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      groups: {
        Row: {
          created_at: string
          id: string
          member_count: number
          name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          member_count: number
          name: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          member_count?: number
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          id: string
          name: string
          username: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id: string
          name: string
          username: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          username?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      claim_email_change_attempt: {
        Args: { _email: string; _user_id: string }
        Returns: string
      }
      create_group: {
        Args: { p_members: Json; p_name: string }
        Returns: string
      }
      create_group_checklist: {
        Args: {
          p_category: string
          p_checklist_date: string
          p_group_id: string
          p_name: string
        }
        Returns: string
      }
      reserve_email_change: {
        Args: { _email: string; _user_id: string }
        Returns: string
      }
      save_group: {
        Args: { p_group_id: string; p_members: Json; p_name: string }
        Returns: string
      }
      save_group_checklist_members: {
        Args: { p_checklist_id: string; p_members: Json; p_version: number }
        Returns: number
      }
      save_new_group_checklist: {
        Args: {
          p_category: string
          p_checklist_date: string
          p_group_id: string
          p_members: Json
          p_name: string
        }
        Returns: string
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
