export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      cash_checks: {
        Row: { user_id:string;list_id:string;currency:string;confirmed_on:string;daviplata:number;nequi:number;cash:number;baseline:number }
        Insert: Database["public"]["Tables"]["cash_checks"]["Row"]
        Update: Partial<Database["public"]["Tables"]["cash_checks"]["Row"]>
        Relationships: []
      }
      budgets: {
        Row: {
          amount: number
          category_id: string
          currency: string
          id: string
          list_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          category_id: string
          currency: string
          id?: string
          list_id: string
        }
        Update: {
          amount?: number
          category_id?: string
          currency?: string
          id?: string
          list_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "budgets_category_same_list_fkey"
            columns: ["list_id", "category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["list_id", "id"]
          },
          {
            foreignKeyName: "budgets_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "lists"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          report_group: string | null
          color: string
          created_at: string
          emoji: string
          id: string
          keywords: string[]
          kind: Database["public"]["Enums"]["category_kind"]
          list_id: string
          name: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          report_group?: string | null
          color?: string
          created_at?: string
          emoji: string
          id?: string
          keywords?: string[]
          kind?: Database["public"]["Enums"]["category_kind"]
          list_id: string
          name: string
          sort_order?: number
        }
        Update: {
          report_group?: string | null
          color?: string
          created_at?: string
          emoji?: string
          id?: string
          keywords?: string[]
          kind?: Database["public"]["Enums"]["category_kind"]
          list_id?: string
          name?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "categories_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "lists"
            referencedColumns: ["id"]
          },
        ]
      }
      category_undo: {
        Row: {
          budgets: NonNullable<Json>
          category: NonNullable<Json>
          expires_at: string
          list_id: string
          recurring_ids: string[]
          token: string
          transaction_ids: string[]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          budgets: NonNullable<Json>
          category: NonNullable<Json>
          expires_at?: string
          list_id: string
          recurring_ids: string[]
          token?: string
          transaction_ids: string[]
          user_id: string
        }
        Update: {
          budgets?: NonNullable<Json>
          category?: NonNullable<Json>
          expires_at?: string
          list_id?: string
          recurring_ids?: string[]
          token?: string
          transaction_ids?: string[]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "category_undo_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "lists"
            referencedColumns: ["id"]
          },
        ]
      }
      list_members: {
        Row: {
          joined_at: string
          list_id: string
          role: Database["public"]["Enums"]["list_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          joined_at?: string
          list_id: string
          role?: Database["public"]["Enums"]["list_role"]
          user_id: string
        }
        Update: {
          joined_at?: string
          list_id?: string
          role?: Database["public"]["Enums"]["list_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "list_members_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "lists"
            referencedColumns: ["id"]
          },
        ]
      }
      lists: {
        Row: {
          created_at: string
          currency: string
          emoji: string
          id: string
          name: string
          owner_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency?: string
          emoji?: string
          id?: string
          name: string
          owner_id: string
        }
        Update: {
          created_at?: string
          currency?: string
          emoji?: string
          id?: string
          name?: string
          owner_id?: string
        }
        Relationships: []
      }
      notification_log: {
        Row: {
          key: string
          sent_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          key: string
          sent_at?: string
          user_id?: string
        }
        Update: {
          key?: string
          sent_at?: string
          user_id?: string
        }
        Relationships: []
      }
      credit_plans: {
        Row: {
          rule_id: string | null
          tracking_from: string
          list_id: string
          currency: string
          name: string
          principal: number
          installment: number
        }
        Insert: {
          rule_id?: string | null
          tracking_from?: string
          list_id: string
          currency: string
          name: string
          principal: number
          installment: number
        }
        Update: {
          rule_id?: string | null
          tracking_from?: string
          list_id?: string
          currency?: string
          name?: string
          principal?: number
          installment?: number
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "credit_plans_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "lists"
            referencedColumns: ["id"]
          },
        ]
      }
      pay_plans: {
        Row: {
          list_id: string
          currency: string
          first_day: number
          second_day: number
          income: number
          obligations: number
          needs: number
          savings: number
          extra: number
          wants: number
          categories: string[]
        }
        Insert: {
          list_id: string
          currency: string
          first_day: number
          second_day: number
          income: number
          obligations: number
          needs: number
          savings: number
          extra: number
          wants: number
          categories: string[]
        }
        Update: {
          list_id?: string
          currency?: string
          first_day?: number
          second_day?: number
          income?: number
          obligations?: number
          needs?: number
          savings?: number
          extra?: number
          wants?: number
          categories?: string[]
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "pay_plans_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "lists"
            referencedColumns: ["id"]
          },
        ]
      }
      pockets: {
        Row: {
          id: string
          list_id: string
          currency: string
          name: string
          target: number | null
          for_debt: boolean
          opening: number
          created_at: string
        }
        Insert: {
          id: string
          list_id: string
          currency: string
          name: string
          target?: number | null
          for_debt?: boolean
          opening: number
          created_at?: string
        }
        Update: {
          id?: string
          list_id?: string
          currency?: string
          name?: string
          target?: number | null
          for_debt?: boolean
          opening?: number
          created_at?: string
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "pockets_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "lists"
            referencedColumns: ["id"]
          },
        ]
      }
      pocket_entries: {
        Row: {
          id: string
          pocket_id: string
          amount: number
          occurred_on: string
          created_at: string
        }
        Insert: {
          id: string
          pocket_id: string
          amount: number
          occurred_on: string
          created_at?: string
        }
        Update: {
          id?: string
          pocket_id?: string
          amount?: number
          occurred_on?: string
          created_at?: string
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "pocket_entries_pocket_id_fkey"
            columns: ["pocket_id"]
            isOneToOne: false
            referencedRelation: "pockets"
            referencedColumns: ["id"]
          },
        ]
      }
      pay_tasks: {
        Row: { user_id: string; list_id: string; currency: string; period_start: string; task: string; checked_at: string }
        Insert: { user_id?: string; list_id: string; currency: string; period_start: string; task: string; checked_at?: string }
        Update: { user_id?: string; list_id?: string; currency?: string; period_start?: string; task?: string; checked_at?: string }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "pay_tasks_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "lists"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_history: {
        Row: { list_id: string; currency: string; effective_on: string; snapshot: Json }
        Insert: { list_id: string; currency: string; effective_on: string; snapshot: Json }
        Update: { list_id?: string; currency?: string; effective_on?: string; snapshot?: Json }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "plan_history_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "lists"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          daily_reminder_at: string | null
          default_currency: string
          display_name: string | null
          id: string
          locale: string
          notify_pay_period: boolean
          notify_savings: boolean
          notify_credit: boolean
          notify_budget: boolean
          notify_hide_amounts: boolean
          notify_month_close: boolean
          notify_recurring: boolean
          time_zone: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          daily_reminder_at?: string | null
          default_currency?: string
          display_name?: string | null
          id: string
          locale?: string
          notify_pay_period?: boolean
          notify_savings?: boolean
          notify_credit?: boolean
          notify_budget?: boolean
          notify_hide_amounts?: boolean
          notify_month_close?: boolean
          notify_recurring?: boolean
          time_zone?: string
        }
        Update: {
          created_at?: string
          daily_reminder_at?: string | null
          default_currency?: string
          display_name?: string | null
          id?: string
          locale?: string
          notify_pay_period?: boolean
          notify_savings?: boolean
          notify_credit?: boolean
          notify_budget?: boolean
          notify_hide_amounts?: boolean
          notify_month_close?: boolean
          notify_recurring?: boolean
          time_zone?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          user_agent: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          user_agent?: string
          user_id?: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          user_agent?: string
          user_id?: string
        }
        Relationships: []
      }
      recurring_transactions: {
        Row: {
          credit_reminder: boolean
          amount: number
          category_id: string | null
          created_at: string
          created_by: string
          currency: string
          end_date: string | null
          first_day: number | null
          frequency: Database["public"]["Enums"]["recurrence_frequency"]
          generated_count: number
          id: string
          kind: Database["public"]["Enums"]["category_kind"]
          list_id: string
          next_run: string
          note: string
          second_day: number | null
          start_date: string
        }
        ComputedFields: never
        Insert: {
          credit_reminder?: boolean
          amount: number
          category_id?: string | null
          created_at?: string
          created_by?: string
          currency: string
          end_date?: string | null
          first_day?: number | null
          frequency?: Database["public"]["Enums"]["recurrence_frequency"]
          generated_count?: number
          id?: string
          kind?: Database["public"]["Enums"]["category_kind"]
          list_id: string
          next_run: string
          note?: string
          second_day?: number | null
          start_date: string
        }
        Update: {
          credit_reminder?: boolean
          amount?: number
          category_id?: string | null
          created_at?: string
          created_by?: string
          currency?: string
          end_date?: string | null
          first_day?: number | null
          frequency?: Database["public"]["Enums"]["recurrence_frequency"]
          generated_count?: number
          id?: string
          kind?: Database["public"]["Enums"]["category_kind"]
          list_id?: string
          next_run?: string
          note?: string
          second_day?: number | null
          start_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "recurring_transactions_list_id_category_id_fkey"
            columns: ["list_id", "category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["list_id", "id"]
          },
          {
            foreignKeyName: "recurring_transactions_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "lists"
            referencedColumns: ["id"]
          },
        ]
      }
      transactions: {
        Row: {
          agenda_due: string | null
          amount: number
          category_id: string | null
          created_at: string
          created_by: string
          currency: string
          id: string
          kind: Database["public"]["Enums"]["category_kind"]
          list_id: string
          note: string
          occurred_on: string
          recurring_id: string | null
          source: Database["public"]["Enums"]["transaction_source"]
        }
        ComputedFields: never
        Insert: {
          amount: number
          category_id?: string | null
          created_at?: string
          created_by?: string
          currency: string
          id?: string
          kind?: Database["public"]["Enums"]["category_kind"]
          list_id: string
          note?: string
          occurred_on?: string
          recurring_id?: string | null
          source?: Database["public"]["Enums"]["transaction_source"]
        }
        Update: {
          amount?: number
          category_id?: string | null
          created_at?: string
          created_by?: string
          currency?: string
          id?: string
          kind?: Database["public"]["Enums"]["category_kind"]
          list_id?: string
          note?: string
          occurred_on?: string
          recurring_id?: string | null
          source?: Database["public"]["Enums"]["transaction_source"]
        }
        Relationships: [
          {
            foreignKeyName: "transactions_category_same_list_fkey"
            columns: ["list_id", "category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["list_id", "id"]
          },
          {
            foreignKeyName: "transactions_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_recurring_id_fkey"
            columns: ["recurring_id"]
            isOneToOne: false
            referencedRelation: "recurring_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      analytics_get_preference: { Args: { p_device: string }; Returns: Json }
      analytics_ingest: {
        Args: { p_device: string; p_events: Json; p_version: number }
        Returns: string[]
      }
      analytics_heatmap: {
        Args: { p_from: string; p_to: string; p_release: string | null; p_device: string | null; p_route: string | null; p_surface: string; p_layout: string }
        Returns: Json
      }
      analytics_paths: {
        Args: { p_from: string; p_to: string; p_release: string | null; p_device: string | null; p_route: string | null }
        Returns: Json
      }
      analytics_rule_activate: {
        Args: { p_id: string; p_version: number | null; p_revision: number }
        Returns: number
      }
      analytics_rule_publish: {
        Args: { p_id: string; p_revision: number }
        Returns: number
      }
      analytics_rule_save: {
        Args: { p_id: string; p_draft: Json; p_revision: number }
        Returns: number
      }
      analytics_rules_active: { Args: never; Returns: Json }
      analytics_rules_admin: { Args: never; Returns: Json }
      analytics_rules_switch: { Args: { p_on: boolean }; Returns: undefined }
      analytics_insight_claim: {
        Args: { p_key: string; p_limit: number | null }
        Returns: Json
      }
      analytics_insight_store: {
        Args: { p_key: string; p_insights: Json }
        Returns: undefined
      }
      analytics_experiment_assign: {
        Args: { p_experiment: string }
        Returns: string
      }
      analytics_experiment_start: {
        Args: {
          p_baseline: number
          p_days: number
          p_effect: number
          p_rule: string
          p_sample: number
          p_version: number
        }
        Returns: string
      }
      analytics_experiment_stop: { Args: { p_id: string }; Returns: undefined }
      analytics_experiments_admin: { Args: never; Returns: Json }
      analytics_is_admin: { Args: never; Returns: boolean }
      analytics_sessions: {
        Args: { p_from: string; p_to: string; p_release: string | null; p_device: string | null; p_route: string | null; p_before: string | null }
        Returns: Json
      }
      analytics_summary: {
        Args: { p_from: string; p_to: string; p_release: string | null; p_device: string | null; p_route: string | null }
        Returns: Json
      }
      analytics_timeline: {
        Args: { p_after: number; p_session: string }
        Returns: Json
      }
      analytics_set_preference: {
        Args: {
          p_device: string
          p_enabled: boolean
          p_personalization: boolean
        }
        Returns: Json
      }
      personal_due:{Args:{p_list:string;p_currency:string;p_loan:string;p_due?:string};Returns:boolean}
      personal_delete:{Args:{p_list:string;p_currency:string;p_id:string};Returns:boolean}
      personal_snapshot:{Args:{p_list:string;p_currency:string};Returns:Json}
      offline_home: { Args: { p_list:string; p_currency:string; p_today:string; p_ids:string[] }; Returns: Json }
      offline_accept: { Args: { p_op: Json }; Returns: string }
      personal_entry:{Args:{p_list:string;p_currency:string;p_id:string;p_day:string;p_person:string;p_borrowed:boolean;p_cents:number;p_due?:string;p_loan?:string};Returns:undefined}
      home_flow: {Args:{p_list:string;p_currency:string;p_today:string;p_from:string};Returns:number}
      home_dues: {Args:{p_list:string;p_currency:string;p_payday:string};Returns:{day:string;label:string;cents:number}[]}
      clamp_month_day: {
        Args: { p_day: number; p_month: string }
        Returns: string
      }
      delete_category_with_undo: {
        Args: { p_category_id: string }
        Returns: string
      }
      agenda_advance: { Args: { p_rule: string }; Returns: undefined }
      agenda_pay: { Args: { p_list: string; p_rule: string; p_due: string; p_paid: string; p_cents: number; p_currency: string }; Returns: boolean }
      agenda_link:{Args:{p_list:string;p_rule:string;p_due:string;p_tx:string};Returns:boolean}
      generate_recurring: {
        Args: { p_list_id?: string; p_until?: string }
        Returns: number
      }
      is_list_member: { Args: { p_list_id: string }; Returns: boolean }
      is_list_owner: { Args: { p_list_id: string }; Returns: boolean }
      local_now: { Args: { p_time_zone: string }; Returns: string }
      local_today: { Args: { p_time_zone: string }; Returns: string }
      push_budget_alert: {
        Args: {
          p_category_id: string
          p_currency: string
          p_occurred_on: string
        }
        Returns: {
          data: Json
          hide_amounts: boolean
          key: string
          kind: string
          locale: string
          subscriptions: Json
        }[]
      }
      push_due: {
        Args: { p_secret: string }
        Returns: {
          data: Json
          hide_amounts: boolean
          key: string
          kind: string
          locale: string
          subscriptions: Json
          user_id: string
        }[]
      }
      push_forget: {
        Args: { p_endpoints: string[]; p_secret: string }
        Returns: undefined
      }
      recurrence_date: {
        Args: {
          p_first_day?: number
          p_frequency: Database["public"]["Enums"]["recurrence_frequency"]
          p_n: number
          p_second_day?: number
          p_start: string
        }
        Returns: string
      }
      restore_category: { Args: { p_token: string }; Returns: undefined }
      restore_recurring: {
        Args: { p_ids: string[]; p_row: Json }
        Returns: undefined
      }
      restore_transaction: { Args: { p_row: Json }; Returns: undefined }
      semimonthly_date: {
        Args: {
          p_first_day: number
          p_n: number
          p_second_day: number
          p_start: string
        }
        Returns: string
      }
      period_activity: {
        Args: { p_list: string; p_currency: string; p_from: string; p_to: string }
        Returns: Json
      }
      assign_credit: {
        Args: { p_list: string; p_currency: string; p_credit: string; p_tx: string; p_paid: number; p_capital: number; p_remove: boolean }
        Returns: boolean
      }
      credit_activity: {
        Args: { p_list: string; p_currency: string; p_today: string }
        Returns: { tx: string; day: string; paid: number; note: string; credit: string | null; capital: number | null; automatic: boolean }[]
      }
      move_pocket: {
        Args: { p_list: string; p_currency: string; p_id: string; p_request: string; p_amount: number; p_day: string }
        Returns: boolean
      }
      pocket_summary: {
        Args: { p_list: string; p_currency: string; p_from: string; p_to: string }
        Returns: {id: string; name: string; target: number | null; opening: number; balance: number; net: number; history: Json}[]
      }
      transaction_summary: {
        Args: {
          p_category?: string
          p_from?: string
          p_list: string
          p_q?: string
          p_to?: string
        }
        Returns: {
          category_id: string
          currency: string
          kind: Database["public"]["Enums"]["category_kind"]
          total_cents: number
          transaction_count: number
        }[]
      }
    }
    Enums: {
      category_kind: "expense" | "income"
      list_role: "owner" | "editor"
      recurrence_frequency: "weekly" | "monthly" | "yearly" | "semimonthly"
      transaction_source: "manual" | "text" | "voice" | "ai" | "recurring"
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
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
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
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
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
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      category_kind: ["expense", "income"],
      list_role: ["owner", "editor"],
      recurrence_frequency: ["weekly", "monthly", "yearly", "semimonthly"],
      transaction_source: ["manual", "text", "voice", "ai", "recurring"],
    },
  },
} as const
