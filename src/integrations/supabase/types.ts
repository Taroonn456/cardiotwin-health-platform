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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      assessment_history: {
        Row: {
          created_at: string
          data: Json | null
          id: string
          kind: string
          patient_id: string | null
          summary: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data?: Json | null
          id?: string
          kind: string
          patient_id?: string | null
          summary: string
          user_id: string
        }
        Update: {
          created_at?: string
          data?: Json | null
          id?: string
          kind?: string
          patient_id?: string | null
          summary?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assessment_history_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      clinical_data: {
        Row: {
          cholesterol: number | null
          diabetes: boolean | null
          diastolic_bp: number | null
          heart_rate: number | null
          id: string
          magnesium: number | null
          notes: string | null
          patient_id: string | null
          potassium: number | null
          recorded_at: string
          smoker: boolean | null
          systolic_bp: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cholesterol?: number | null
          diabetes?: boolean | null
          diastolic_bp?: number | null
          heart_rate?: number | null
          id?: string
          magnesium?: number | null
          notes?: string | null
          patient_id?: string | null
          potassium?: number | null
          recorded_at?: string
          smoker?: boolean | null
          systolic_bp?: number | null
          user_id: string
        }
        Update: {
          cholesterol?: number | null
          diabetes?: boolean | null
          diastolic_bp?: number | null
          heart_rate?: number | null
          id?: string
          magnesium?: number | null
          notes?: string | null
          patient_id?: string | null
          potassium?: number | null
          recorded_at?: string
          smoker?: boolean | null
          systolic_bp?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "clinical_data_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      ecg_records: {
        Row: {
          created_at: string
          features: Json | null
          file_name: string
          file_path: string
          file_size: number
          heart_rate: number | null
          id: string
          mime_type: string | null
          patient_id: string | null
          pr_ms: number | null
          qrs_ms: number | null
          qt_ms: number | null
          qtc_ms: number | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          features?: Json | null
          file_name: string
          file_path: string
          file_size: number
          heart_rate?: number | null
          id?: string
          mime_type?: string | null
          patient_id?: string | null
          pr_ms?: number | null
          qrs_ms?: number | null
          qt_ms?: number | null
          qtc_ms?: number | null
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          features?: Json | null
          file_name?: string
          file_path?: string
          file_size?: number
          heart_rate?: number | null
          id?: string
          mime_type?: string | null
          patient_id?: string | null
          pr_ms?: number | null
          qrs_ms?: number | null
          qt_ms?: number | null
          qtc_ms?: number | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ecg_records_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      explanations: {
        Row: {
          created_at: string
          feature_importances: NonNullable<Json>
          id: string
          method: string
          prediction_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          feature_importances: NonNullable<Json>
          id?: string
          method?: string
          prediction_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          feature_importances?: NonNullable<Json>
          id?: string
          method?: string
          prediction_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "explanations_prediction_id_fkey"
            columns: ["prediction_id"]
            isOneToOne: false
            referencedRelation: "predictions"
            referencedColumns: ["id"]
          },
        ]
      }
      medications: {
        Row: {
          drug_class: string
          id: string
          last_updated: string
          name: string
          qt_risk: string
          source_name: string
          source_url: string
          summary: string
        }
        ComputedFields: never
        Insert: {
          drug_class: string
          id?: string
          last_updated: string
          name: string
          qt_risk: string
          source_name: string
          source_url: string
          summary: string
        }
        Update: {
          drug_class?: string
          id?: string
          last_updated?: string
          name?: string
          qt_risk?: string
          source_name?: string
          source_url?: string
          summary?: string
        }
        Relationships: []
      }
      patients: {
        Row: {
          created_at: string
          date_of_birth: string | null
          display_name: string
          height_cm: number | null
          id: string
          sex: string | null
          user_id: string
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date_of_birth?: string | null
          display_name: string
          height_cm?: number | null
          id?: string
          sex?: string | null
          user_id: string
          weight_kg?: number | null
        }
        Update: {
          created_at?: string
          date_of_birth?: string | null
          display_name?: string
          height_cm?: number | null
          id?: string
          sex?: string | null
          user_id?: string
          weight_kg?: number | null
        }
        Relationships: []
      }
      predictions: {
        Row: {
          created_at: string
          ecg_record_id: string | null
          id: string
          is_validated: boolean
          model_name: string
          model_version: string | null
          patient_id: string | null
          risk_label: string | null
          risk_score: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ecg_record_id?: string | null
          id?: string
          is_validated?: boolean
          model_name: string
          model_version?: string | null
          patient_id?: string | null
          risk_label?: string | null
          risk_score?: number | null
          user_id: string
        }
        Update: {
          created_at?: string
          ecg_record_id?: string | null
          id?: string
          is_validated?: boolean
          model_name?: string
          model_version?: string | null
          patient_id?: string | null
          risk_label?: string | null
          risk_score?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "predictions_ecg_record_id_fkey"
            columns: ["ecg_record_id"]
            isOneToOne: false
            referencedRelation: "ecg_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "predictions_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      user_profiles: {
        Row: {
          age: number
          country_code: string
          created_at: string
          email: string
          full_name: string
          id: string
          location: string
          mobile: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          age: number
          country_code?: string
          created_at?: string
          email: string
          full_name: string
          id: string
          location: string
          mobile: string
          updated_at?: string
        }
        Update: {
          age?: number
          country_code?: string
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          location?: string
          mobile?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      mobile_available: {
        Args: { _cc: string; _mobile: string }
        Returns: boolean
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
