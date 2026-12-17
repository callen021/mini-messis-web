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
      achievements: {
        Row: {
          award_type: string
          category: string
          created_at: string
          description: string
          image: string
          key: string
          name: string
          permanent: boolean
          qualification: string
          repeatable: boolean
          sort_order: number
          sport: Database["public"]["Enums"]["sport"] | null
        }
        ComputedFields: never
        Insert: {
          award_type: string
          category: string
          created_at?: string
          description: string
          image: string
          key: string
          name: string
          permanent?: boolean
          qualification: string
          repeatable?: boolean
          sort_order?: number
          sport?: Database["public"]["Enums"]["sport"] | null
        }
        Update: {
          award_type?: string
          category?: string
          created_at?: string
          description?: string
          image?: string
          key?: string
          name?: string
          permanent?: boolean
          qualification?: string
          repeatable?: boolean
          sort_order?: number
          sport?: Database["public"]["Enums"]["sport"] | null
        }
        Relationships: []
      }
      board_comments: {
        Row: {
          author_id: string
          body: string
          created_at: string
          edited_at: string | null
          id: string
          post_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          created_at?: string
          edited_at?: string | null
          id?: string
          post_id: string
          updated_at?: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          edited_at?: string | null
          id?: string
          post_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "board_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "board_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      board_posts: {
        Row: {
          author_id: string
          body: string
          created_at: string
          edited_at: string | null
          id: string
          is_announcement: boolean
          team_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          created_at?: string
          edited_at?: string | null
          id?: string
          is_announcement?: boolean
          team_id: string
          updated_at?: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          edited_at?: string | null
          id?: string
          is_announcement?: boolean
          team_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "board_posts_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      board_reads: {
        Row: {
          last_read_at: string
          team_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_read_at?: string
          team_id: string
          user_id: string
        }
        Update: {
          last_read_at?: string
          team_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "board_reads_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      clock_ops: {
        Row: {
          bench_before: string[] | null
          clock_seconds: number | null
          created_at: string
          created_by: string | null
          deleted_stints: NonNullable<Json>
          first_serve_before: string | null
          formation_before: string | null
          game_id: string
          id: string
          kind: string
          period_index: number
          score_event_id: string | null
          seq: number
          serving_before: string | null
          slots_before: Json | null
          undone_at: string | null
        }
        ComputedFields: never
        Insert: {
          bench_before?: string[] | null
          clock_seconds?: number | null
          created_at?: string
          created_by?: string | null
          deleted_stints?: NonNullable<Json>
          first_serve_before?: string | null
          formation_before?: string | null
          game_id: string
          id?: string
          kind: string
          period_index: number
          score_event_id?: string | null
          seq?: never
          serving_before?: string | null
          slots_before?: Json | null
          undone_at?: string | null
        }
        Update: {
          bench_before?: string[] | null
          clock_seconds?: number | null
          created_at?: string
          created_by?: string | null
          deleted_stints?: NonNullable<Json>
          first_serve_before?: string | null
          formation_before?: string | null
          game_id?: string
          id?: string
          kind?: string
          period_index?: number
          score_event_id?: string | null
          seq?: never
          serving_before?: string | null
          slots_before?: Json | null
          undone_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clock_ops_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "game_scores"
            referencedColumns: ["game_id"]
          },
          {
            foreignKeyName: "clock_ops_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
        ]
      }
      event_rsvps: {
        Row: {
          game_id: string | null
          id: string
          player_id: string
          practice_id: string | null
          set_by: string | null
          set_by_role: Database["public"]["Enums"]["rsvp_setter"]
          status: Database["public"]["Enums"]["rsvp_status"]
          team_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          game_id?: string | null
          id?: string
          player_id: string
          practice_id?: string | null
          set_by?: string | null
          set_by_role: Database["public"]["Enums"]["rsvp_setter"]
          status: Database["public"]["Enums"]["rsvp_status"]
          team_id: string
          updated_at?: string
        }
        Update: {
          game_id?: string | null
          id?: string
          player_id?: string
          practice_id?: string | null
          set_by?: string | null
          set_by_role?: Database["public"]["Enums"]["rsvp_setter"]
          status?: Database["public"]["Enums"]["rsvp_status"]
          team_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_rsvps_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "game_scores"
            referencedColumns: ["game_id"]
          },
          {
            foreignKeyName: "event_rsvps_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_rsvps_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_rsvps_practice_id_fkey"
            columns: ["practice_id"]
            isOneToOne: false
            referencedRelation: "practices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_rsvps_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      game_checkins: {
        Row: {
          created_at: string
          game_id: string
          player_id: string
          set_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          game_id: string
          player_id: string
          set_by?: string | null
        }
        Update: {
          created_at?: string
          game_id?: string
          player_id?: string
          set_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "game_checkins_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "game_scores"
            referencedColumns: ["game_id"]
          },
          {
            foreignKeyName: "game_checkins_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "game_checkins_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      game_coach_notes: {
        Row: {
          game_id: string
          notes: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          game_id: string
          notes?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          game_id?: string
          notes?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "game_coach_notes_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: true
            referencedRelation: "game_scores"
            referencedColumns: ["game_id"]
          },
          {
            foreignKeyName: "game_coach_notes_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: true
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
        ]
      }
      game_players: {
        Row: {
          available: boolean
          game_id: string
          name_snapshot: string
          number_snapshot: string | null
          player_id: string
        }
        ComputedFields: never
        Insert: {
          available?: boolean
          game_id: string
          name_snapshot: string
          number_snapshot?: string | null
          player_id: string
        }
        Update: {
          available?: boolean
          game_id?: string
          name_snapshot?: string
          number_snapshot?: string | null
          player_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "game_players_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "game_scores"
            referencedColumns: ["game_id"]
          },
          {
            foreignKeyName: "game_players_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "game_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      games: {
        Row: {
          address: string | null
          clock_auto_paused: boolean
          clock_limit: number | null
          clock_period: number
          clock_period_lengths: number[]
          clock_running_since: string | null
          clock_seconds: number
          created_at: string
          finished_at: string | null
          game_date: string
          home_away: Database["public"]["Enums"]["home_away"] | null
          id: string
          keeper_name: string | null
          keeper_user_id: string | null
          location: string | null
          opponent: string
          parent_notes: string | null
          season_id: string
          snack_flagged: boolean
          snack_player_id: string | null
          start_time: string | null
          started_at: string | null
          status: Database["public"]["Enums"]["game_status"]
          team_id: string
          team_name_snapshot: string | null
          updated_at: string
          updated_by: string | null
          vb_first_serve: string | null
          vb_serving: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          clock_auto_paused?: boolean
          clock_limit?: number | null
          clock_period?: number
          clock_period_lengths?: number[]
          clock_running_since?: string | null
          clock_seconds?: number
          created_at?: string
          finished_at?: string | null
          game_date?: string
          home_away?: Database["public"]["Enums"]["home_away"] | null
          id?: string
          keeper_name?: string | null
          keeper_user_id?: string | null
          location?: string | null
          opponent?: string
          parent_notes?: string | null
          season_id: string
          snack_flagged?: boolean
          snack_player_id?: string | null
          start_time?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["game_status"]
          team_id: string
          team_name_snapshot?: string | null
          updated_at?: string
          updated_by?: string | null
          vb_first_serve?: string | null
          vb_serving?: string | null
        }
        Update: {
          address?: string | null
          clock_auto_paused?: boolean
          clock_limit?: number | null
          clock_period?: number
          clock_period_lengths?: number[]
          clock_running_since?: string | null
          clock_seconds?: number
          created_at?: string
          finished_at?: string | null
          game_date?: string
          home_away?: Database["public"]["Enums"]["home_away"] | null
          id?: string
          keeper_name?: string | null
          keeper_user_id?: string | null
          location?: string | null
          opponent?: string
          parent_notes?: string | null
          season_id?: string
          snack_flagged?: boolean
          snack_player_id?: string | null
          start_time?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["game_status"]
          team_id?: string
          team_name_snapshot?: string | null
          updated_at?: string
          updated_by?: string | null
          vb_first_serve?: string | null
          vb_serving?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "games_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "games_snack_player_id_fkey"
            columns: ["snack_player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "games_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      home_drill_attempts: {
        Row: {
          created_at: string
          done_on: string
          id: string
          is_record: boolean
          item_id: string
          kind: string
          level: number
          mode: Database["public"]["Enums"]["drill_mode"]
          old_course: boolean
          player_id: string
          previous_best_reps: number | null
          previous_best_seconds: number | null
          recorded_by: string | null
          reps: number | null
          request_id: string | null
          seconds: number | null
          unlocked_level: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          done_on: string
          id?: string
          is_record?: boolean
          item_id: string
          kind: string
          level: number
          mode?: Database["public"]["Enums"]["drill_mode"]
          old_course?: boolean
          player_id: string
          previous_best_reps?: number | null
          previous_best_seconds?: number | null
          recorded_by?: string | null
          reps?: number | null
          request_id?: string | null
          seconds?: number | null
          unlocked_level?: number | null
        }
        Update: {
          created_at?: string
          done_on?: string
          id?: string
          is_record?: boolean
          item_id?: string
          kind?: string
          level?: number
          mode?: Database["public"]["Enums"]["drill_mode"]
          old_course?: boolean
          player_id?: string
          previous_best_reps?: number | null
          previous_best_seconds?: number | null
          recorded_by?: string | null
          reps?: number | null
          request_id?: string | null
          seconds?: number | null
          unlocked_level?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "home_drill_attempts_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "library_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "home_drill_attempts_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      home_drill_completions: {
        Row: {
          created_at: string
          done_on: string
          id: string
          item_id: string
          level: number
          mode: Database["public"]["Enums"]["drill_mode"]
          player_id: string
          recorded_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          done_on?: string
          id?: string
          item_id: string
          level: number
          mode: Database["public"]["Enums"]["drill_mode"]
          player_id: string
          recorded_by?: string | null
        }
        Update: {
          created_at?: string
          done_on?: string
          id?: string
          item_id?: string
          level?: number
          mode?: Database["public"]["Enums"]["drill_mode"]
          player_id?: string
          recorded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "home_drill_completions_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "library_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "home_drill_completions_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      home_drill_level_overrides: {
        Row: {
          item_id: string
          level: number
          player_id: string
          set_at: string
          set_by: string | null
        }
        ComputedFields: never
        Insert: {
          item_id: string
          level: number
          player_id: string
          set_at?: string
          set_by?: string | null
        }
        Update: {
          item_id?: string
          level?: number
          player_id?: string
          set_at?: string
          set_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "home_drill_level_overrides_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "library_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "home_drill_level_overrides_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      home_drill_times: {
        Row: {
          created_at: string
          id: string
          item_id: string
          level: number
          player_id: string
          recorded_by: string | null
          run_on: string
          seconds: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          item_id: string
          level: number
          player_id: string
          recorded_by?: string | null
          run_on?: string
          seconds: number
        }
        Update: {
          created_at?: string
          id?: string
          item_id?: string
          level?: number
          player_id?: string
          recorded_by?: string | null
          run_on?: string
          seconds?: number
        }
        Relationships: [
          {
            foreignKeyName: "home_drill_times_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "library_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "home_drill_times_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      join_attempts: {
        Row: {
          attempted_at: string
          code_tried: string
          id: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempted_at?: string
          code_tried: string
          id?: never
          user_id: string
        }
        Update: {
          attempted_at?: string
          code_tried?: string
          id?: never
          user_id?: string
        }
        Relationships: []
      }
      library_items: {
        Row: {
          age_max: number | null
          age_min: number | null
          category: string
          content: NonNullable<Json>
          created_at: string
          id: string
          is_published: boolean
          slug: string
          sort_order: number
          sport: Database["public"]["Enums"]["sport"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          age_max?: number | null
          age_min?: number | null
          category: string
          content?: NonNullable<Json>
          created_at?: string
          id?: string
          is_published?: boolean
          slug: string
          sort_order?: number
          sport: Database["public"]["Enums"]["sport"]
          title: string
          updated_at?: string
        }
        Update: {
          age_max?: number | null
          age_min?: number | null
          category?: string
          content?: NonNullable<Json>
          created_at?: string
          id?: string
          is_published?: boolean
          slug?: string
          sort_order?: number
          sport?: Database["public"]["Enums"]["sport"]
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      lines: {
        Row: {
          created_at: string
          id: string
          kind: string
          name: string
          player_ids: string[]
          slot: number
          team_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          name?: string
          player_ids?: string[]
          slot: number
          team_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          name?: string
          player_ids?: string[]
          slot?: number
          team_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lines_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      lineup_slots: {
        Row: {
          auto_picked: boolean
          lineup_id: string
          player_id: string | null
          position_code: string
          position_role: string
          slot_index: number
        }
        ComputedFields: never
        Insert: {
          auto_picked?: boolean
          lineup_id: string
          player_id?: string | null
          position_code: string
          position_role: string
          slot_index: number
        }
        Update: {
          auto_picked?: boolean
          lineup_id?: string
          player_id?: string | null
          position_code?: string
          position_role?: string
          slot_index?: number
        }
        Relationships: [
          {
            foreignKeyName: "lineup_slots_lineup_id_fkey"
            columns: ["lineup_id"]
            isOneToOne: false
            referencedRelation: "lineups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lineup_slots_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      lineups: {
        Row: {
          bench_order: string[]
          created_at: string
          formation_name: string
          game_id: string | null
          id: string
          period_index: number
          team_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bench_order?: string[]
          created_at?: string
          formation_name: string
          game_id?: string | null
          id?: string
          period_index: number
          team_id: string
          updated_at?: string
        }
        Update: {
          bench_order?: string[]
          created_at?: string
          formation_name?: string
          game_id?: string | null
          id?: string
          period_index?: number
          team_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lineups_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "game_scores"
            referencedColumns: ["game_id"]
          },
          {
            foreignKeyName: "lineups_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lineups_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      plate_appearances: {
        Row: {
          created_at: string
          created_by: string | null
          game_id: string
          id: string
          inning: number
          occurred_at: string
          player_id: string
          rbi: number
          result: Database["public"]["Enums"]["pa_result"]
          sequence: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          game_id: string
          id?: string
          inning: number
          occurred_at?: string
          player_id: string
          rbi?: number
          result?: Database["public"]["Enums"]["pa_result"]
          sequence?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          game_id?: string
          id?: string
          inning?: number
          occurred_at?: string
          player_id?: string
          rbi?: number
          result?: Database["public"]["Enums"]["pa_result"]
          sequence?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "plate_appearances_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "game_scores"
            referencedColumns: ["game_id"]
          },
          {
            foreignKeyName: "plate_appearances_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plate_appearances_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      player_achievements: {
        Row: {
          achievement_key: string
          awarded_by: string | null
          created_at: string
          earned_on: string
          game_id: string | null
          id: string
          player_id: string
          practice_id: string | null
          source_key: string
        }
        ComputedFields: never
        Insert: {
          achievement_key: string
          awarded_by?: string | null
          created_at?: string
          earned_on: string
          game_id?: string | null
          id?: string
          player_id: string
          practice_id?: string | null
          source_key?: string
        }
        Update: {
          achievement_key?: string
          awarded_by?: string | null
          created_at?: string
          earned_on?: string
          game_id?: string | null
          id?: string
          player_id?: string
          practice_id?: string | null
          source_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_achievements_achievement_key_fkey"
            columns: ["achievement_key"]
            isOneToOne: false
            referencedRelation: "achievements"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "player_achievements_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "game_scores"
            referencedColumns: ["game_id"]
          },
          {
            foreignKeyName: "player_achievements_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_achievements_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_achievements_practice_id_fkey"
            columns: ["practice_id"]
            isOneToOne: false
            referencedRelation: "practices"
            referencedColumns: ["id"]
          },
        ]
      }
      player_allergies: {
        Row: {
          allergens: string[]
          notes: string | null
          other: string | null
          player_id: string
          status: Database["public"]["Enums"]["allergy_status"]
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          allergens?: string[]
          notes?: string | null
          other?: string | null
          player_id: string
          status: Database["public"]["Enums"]["allergy_status"]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          allergens?: string[]
          notes?: string | null
          other?: string | null
          player_id?: string
          status?: Database["public"]["Enums"]["allergy_status"]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "player_allergies_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      player_contacts: {
        Row: {
          created_at: string
          email: string | null
          id: string
          name: string
          phone: string | null
          player_id: string
          relationship: string | null
          share_with_team: boolean
          sort_order: number
          updated_at: string
          updated_by: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          name: string
          phone?: string | null
          player_id: string
          relationship?: string | null
          share_with_team?: boolean
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          phone?: string | null
          player_id?: string
          relationship?: string | null
          share_with_team?: boolean
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "player_contacts_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      player_details: {
        Row: {
          birthdate: string | null
          player_id: string
          shirt_size: Database["public"]["Enums"]["shirt_size"] | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          birthdate?: string | null
          player_id: string
          shirt_size?: Database["public"]["Enums"]["shirt_size"] | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          birthdate?: string | null
          player_id?: string
          shirt_size?: Database["public"]["Enums"]["shirt_size"] | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "player_details_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      player_guardians: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          id: string
          player_id: string
          relationship: string | null
          status: Database["public"]["Enums"]["guardian_status"]
          unlisted_child_name: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          id?: string
          player_id: string
          relationship?: string | null
          status?: Database["public"]["Enums"]["guardian_status"]
          unlisted_child_name?: string | null
          user_id: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          id?: string
          player_id?: string
          relationship?: string | null
          status?: Database["public"]["Enums"]["guardian_status"]
          unlisted_child_name?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_guardians_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      player_position_prefs: {
        Row: {
          group_key: string
          level: Database["public"]["Enums"]["position_pref"]
          player_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          group_key: string
          level?: Database["public"]["Enums"]["position_pref"]
          player_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          group_key?: string
          level?: Database["public"]["Enums"]["position_pref"]
          player_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "player_position_prefs_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      player_training: {
        Row: {
          carried_from: string | null
          carried_streak: number
          longest_streak: number
          milestones: number[]
          player_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          carried_from?: string | null
          carried_streak?: number
          longest_streak?: number
          milestones?: number[]
          player_id: string
          updated_at?: string
        }
        Update: {
          carried_from?: string | null
          carried_streak?: number
          longest_streak?: number
          milestones?: number[]
          player_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_training_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      players: {
        Row: {
          archived_at: string | null
          batting_order: number | null
          created_at: string
          first_name: string
          id: string
          is_available: boolean
          jersey_number: string | null
          last_name: string | null
          sort_order: number
          team_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          batting_order?: number | null
          created_at?: string
          first_name: string
          id?: string
          is_available?: boolean
          jersey_number?: string | null
          last_name?: string | null
          sort_order?: number
          team_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          archived_at?: string | null
          batting_order?: number | null
          created_at?: string
          first_name?: string
          id?: string
          is_available?: boolean
          jersey_number?: string | null
          last_name?: string | null
          sort_order?: number
          team_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "players_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      practice_checkins: {
        Row: {
          created_at: string
          player_id: string
          practice_id: string
          set_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          player_id: string
          practice_id: string
          set_by?: string | null
        }
        Update: {
          created_at?: string
          player_id?: string
          practice_id?: string
          set_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "practice_checkins_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practice_checkins_practice_id_fkey"
            columns: ["practice_id"]
            isOneToOne: false
            referencedRelation: "practices"
            referencedColumns: ["id"]
          },
        ]
      }
      practices: {
        Row: {
          address: string | null
          created_at: string
          created_by: string | null
          end_time: string | null
          id: string
          location: string | null
          notes: string | null
          practice_date: string
          season_id: string
          snack_flagged: boolean
          snack_player_id: string | null
          start_time: string | null
          status: Database["public"]["Enums"]["practice_status"]
          team_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string
          created_by?: string | null
          end_time?: string | null
          id?: string
          location?: string | null
          notes?: string | null
          practice_date: string
          season_id: string
          snack_flagged?: boolean
          snack_player_id?: string | null
          start_time?: string | null
          status?: Database["public"]["Enums"]["practice_status"]
          team_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          address?: string | null
          created_at?: string
          created_by?: string | null
          end_time?: string | null
          id?: string
          location?: string | null
          notes?: string | null
          practice_date?: string
          season_id?: string
          snack_flagged?: boolean
          snack_player_id?: string | null
          start_time?: string | null
          status?: Database["public"]["Enums"]["practice_status"]
          team_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "practices_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practices_snack_player_id_fkey"
            columns: ["snack_player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "practices_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string
          field_view: Database["public"]["Enums"]["field_view"]
          id: string
          is_platform_admin: boolean
          last_team_id: string | null
          theme: Database["public"]["Enums"]["theme"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string
          field_view?: Database["public"]["Enums"]["field_view"]
          id: string
          is_platform_admin?: boolean
          last_team_id?: string | null
          theme?: Database["public"]["Enums"]["theme"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string
          field_view?: Database["public"]["Enums"]["field_view"]
          id?: string
          is_platform_admin?: boolean
          last_team_id?: string | null
          theme?: Database["public"]["Enums"]["theme"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_last_team_fk"
            columns: ["last_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      score_events: {
        Row: {
          assist_player_id: string | null
          clock_seconds: number | null
          created_at: string
          created_by: string | null
          event_type: string
          game_id: string
          id: string
          occurred_at: string
          period_index: number
          points: number
          scorer_player_id: string | null
          side: Database["public"]["Enums"]["score_side"]
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          assist_player_id?: string | null
          clock_seconds?: number | null
          created_at?: string
          created_by?: string | null
          event_type: string
          game_id: string
          id?: string
          occurred_at?: string
          period_index: number
          points: number
          scorer_player_id?: string | null
          side: Database["public"]["Enums"]["score_side"]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          assist_player_id?: string | null
          clock_seconds?: number | null
          created_at?: string
          created_by?: string | null
          event_type?: string
          game_id?: string
          id?: string
          occurred_at?: string
          period_index?: number
          points?: number
          scorer_player_id?: string | null
          side?: Database["public"]["Enums"]["score_side"]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "score_events_assist_player_id_fkey"
            columns: ["assist_player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "score_events_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "game_scores"
            referencedColumns: ["game_id"]
          },
          {
            foreignKeyName: "score_events_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "score_events_scorer_player_id_fkey"
            columns: ["scorer_player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      seasons: {
        Row: {
          created_at: string
          ends_on: string | null
          id: string
          is_current: boolean
          name: string
          starts_on: string | null
          team_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ends_on?: string | null
          id?: string
          is_current?: boolean
          name: string
          starts_on?: string | null
          team_id: string
        }
        Update: {
          created_at?: string
          ends_on?: string | null
          id?: string
          is_current?: boolean
          name?: string
          starts_on?: string | null
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "seasons_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      skill_results: {
        Row: {
          attempts: number | null
          conditions: string | null
          created_at: string
          id: string
          note: string | null
          player_id: string
          recorded_by: string | null
          side: Database["public"]["Enums"]["body_side"] | null
          skill_test_id: string
          source: Database["public"]["Enums"]["skill_source"]
          tested_on: string
          updated_at: string
          updated_by: string | null
          value: number
        }
        ComputedFields: never
        Insert: {
          attempts?: number | null
          conditions?: string | null
          created_at?: string
          id?: string
          note?: string | null
          player_id: string
          recorded_by?: string | null
          side?: Database["public"]["Enums"]["body_side"] | null
          skill_test_id: string
          source?: Database["public"]["Enums"]["skill_source"]
          tested_on?: string
          updated_at?: string
          updated_by?: string | null
          value: number
        }
        Update: {
          attempts?: number | null
          conditions?: string | null
          created_at?: string
          id?: string
          note?: string | null
          player_id?: string
          recorded_by?: string | null
          side?: Database["public"]["Enums"]["body_side"] | null
          skill_test_id?: string
          source?: Database["public"]["Enums"]["skill_source"]
          tested_on?: string
          updated_at?: string
          updated_by?: string | null
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "skill_results_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "skill_results_skill_test_id_fkey"
            columns: ["skill_test_id"]
            isOneToOne: false
            referencedRelation: "skill_tests"
            referencedColumns: ["id"]
          },
        ]
      }
      skill_tests: {
        Row: {
          attempts: number
          created_at: string
          has_sides: boolean
          higher_is_better: boolean
          id: string
          instructions: string
          is_active: boolean
          key: string
          metric: Database["public"]["Enums"]["skill_metric"]
          name: string
          sort_order: number
          team_id: string
          unit: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          has_sides?: boolean
          higher_is_better?: boolean
          id?: string
          instructions?: string
          is_active?: boolean
          key: string
          metric: Database["public"]["Enums"]["skill_metric"]
          name: string
          sort_order?: number
          team_id: string
          unit?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          attempts?: number
          created_at?: string
          has_sides?: boolean
          higher_is_better?: boolean
          id?: string
          instructions?: string
          is_active?: boolean
          key?: string
          metric?: Database["public"]["Enums"]["skill_metric"]
          name?: string
          sort_order?: number
          team_id?: string
          unit?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "skill_tests_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      stat_events: {
        Row: {
          clock_seconds: number | null
          created_at: string
          created_by: string | null
          game_id: string
          id: string
          occurred_at: string
          period_index: number
          player_id: string
          stat_type: Database["public"]["Enums"]["stat_type"]
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          clock_seconds?: number | null
          created_at?: string
          created_by?: string | null
          game_id: string
          id?: string
          occurred_at?: string
          period_index?: number
          player_id: string
          stat_type: Database["public"]["Enums"]["stat_type"]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          clock_seconds?: number | null
          created_at?: string
          created_by?: string | null
          game_id?: string
          id?: string
          occurred_at?: string
          period_index?: number
          player_id?: string
          stat_type?: Database["public"]["Enums"]["stat_type"]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stat_events_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "game_scores"
            referencedColumns: ["game_id"]
          },
          {
            foreignKeyName: "stat_events_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stat_events_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      stints: {
        Row: {
          clock_end: number | null
          clock_start: number
          closed_by_op: string | null
          continues: boolean
          created_at: string
          created_by: string | null
          game_id: string
          id: string
          opened_by_op: string | null
          period_index: number
          player_id: string
          position_code: string
          position_role: string
          slot_index: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          clock_end?: number | null
          clock_start: number
          closed_by_op?: string | null
          continues?: boolean
          created_at?: string
          created_by?: string | null
          game_id: string
          id?: string
          opened_by_op?: string | null
          period_index: number
          player_id: string
          position_code: string
          position_role: string
          slot_index: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          clock_end?: number | null
          clock_start?: number
          closed_by_op?: string | null
          continues?: boolean
          created_at?: string
          created_by?: string | null
          game_id?: string
          id?: string
          opened_by_op?: string | null
          period_index?: number
          player_id?: string
          position_code?: string
          position_role?: string
          slot_index?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stints_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "game_scores"
            referencedColumns: ["game_id"]
          },
          {
            foreignKeyName: "stints_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stints_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      team_library_overrides: {
        Row: {
          item_id: string
          params: NonNullable<Json>
          team_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          item_id: string
          params?: NonNullable<Json>
          team_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          item_id?: string
          params?: NonNullable<Json>
          team_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "team_library_overrides_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "library_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_library_overrides_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_members: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          contact_phone: string | null
          created_at: string
          id: string
          is_stat_keeper: boolean
          note: string | null
          requested_role: Database["public"]["Enums"]["member_role"] | null
          role: Database["public"]["Enums"]["member_role"]
          status: Database["public"]["Enums"]["member_status"]
          team_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          contact_phone?: string | null
          created_at?: string
          id?: string
          is_stat_keeper?: boolean
          note?: string | null
          requested_role?: Database["public"]["Enums"]["member_role"] | null
          role: Database["public"]["Enums"]["member_role"]
          status?: Database["public"]["Enums"]["member_status"]
          team_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          contact_phone?: string | null
          created_at?: string
          id?: string
          is_stat_keeper?: boolean
          note?: string | null
          requested_role?: Database["public"]["Enums"]["member_role"] | null
          role?: Database["public"]["Enums"]["member_role"]
          status?: Database["public"]["Enums"]["member_status"]
          team_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_members_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          archived_at: string | null
          clock_periods: number
          colors: NonNullable<Json>
          created_at: string
          has_gk: boolean
          id: string
          join_code: string
          join_code_rotated_at: string
          join_enabled: boolean
          last_batter_player_id: string | null
          name: string
          owner_id: string
          parent_stats: Database["public"]["Enums"]["parent_stats"]
          period_minutes: number | null
          periods_count: number
          require_approval: boolean
          side_size: number
          snack_signup: Database["public"]["Enums"]["snack_mode"]
          sport: Database["public"]["Enums"]["sport"]
          time_mode: Database["public"]["Enums"]["time_mode"]
          timezone: string
          tracked_stats: Database["public"]["Enums"]["stat_type"][]
          updated_at: string
          updated_by: string | null
          vb_deciding_points: number
          vb_entry_spot: number
          vb_exit_spot: number
          vb_rotate_bench: boolean
          vb_set_points: number
          vb_win_by_two: boolean
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          clock_periods?: number
          colors?: NonNullable<Json>
          created_at?: string
          has_gk?: boolean
          id?: string
          join_code: string
          join_code_rotated_at?: string
          join_enabled?: boolean
          last_batter_player_id?: string | null
          name: string
          owner_id: string
          parent_stats?: Database["public"]["Enums"]["parent_stats"]
          period_minutes?: number | null
          periods_count: number
          require_approval?: boolean
          side_size: number
          snack_signup?: Database["public"]["Enums"]["snack_mode"]
          sport: Database["public"]["Enums"]["sport"]
          time_mode?: Database["public"]["Enums"]["time_mode"]
          timezone?: string
          tracked_stats?: Database["public"]["Enums"]["stat_type"][]
          updated_at?: string
          updated_by?: string | null
          vb_deciding_points?: number
          vb_entry_spot?: number
          vb_exit_spot?: number
          vb_rotate_bench?: boolean
          vb_set_points?: number
          vb_win_by_two?: boolean
        }
        Update: {
          archived_at?: string | null
          clock_periods?: number
          colors?: NonNullable<Json>
          created_at?: string
          has_gk?: boolean
          id?: string
          join_code?: string
          join_code_rotated_at?: string
          join_enabled?: boolean
          last_batter_player_id?: string | null
          name?: string
          owner_id?: string
          parent_stats?: Database["public"]["Enums"]["parent_stats"]
          period_minutes?: number | null
          periods_count?: number
          require_approval?: boolean
          side_size?: number
          snack_signup?: Database["public"]["Enums"]["snack_mode"]
          sport?: Database["public"]["Enums"]["sport"]
          time_mode?: Database["public"]["Enums"]["time_mode"]
          timezone?: string
          tracked_stats?: Database["public"]["Enums"]["stat_type"][]
          updated_at?: string
          updated_by?: string | null
          vb_deciding_points?: number
          vb_entry_spot?: number
          vb_exit_spot?: number
          vb_rotate_bench?: boolean
          vb_set_points?: number
          vb_win_by_two?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "teams_last_batter_fk"
            columns: ["last_batter_player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      unlisted_child_requests: {
        Row: {
          child_name: string
          created_at: string
          id: string
          member_id: string
        }
        ComputedFields: never
        Insert: {
          child_name: string
          created_at?: string
          id?: string
          member_id: string
        }
        Update: {
          child_name?: string
          created_at?: string
          id?: string
          member_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "unlisted_child_requests_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "team_members"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      game_line_score: {
        Row: {
          game_id: string | null
          period_index: number | null
          points: number | null
          side: Database["public"]["Enums"]["score_side"] | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "score_events_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "game_scores"
            referencedColumns: ["game_id"]
          },
          {
            foreignKeyName: "score_events_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
        ]
      }
      game_scores: {
        Row: {
          game_id: string | null
          them: number | null
          us: number | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      achievement_backfill: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      achievement_backfill_preview: {
        Args: Record<PropertyKey, never>
        Returns: {
          achievement: string
          awards: number
          players: number
          team: string
        }[]
      }
      achievement_candidates: {
        Args: { p_team_id: string }
        Returns: {
          achievement_key: string
          earned_on: string
          game_id: string
          player_id: string
          source_key: string
        }[]
      }
      admin_add_member: {
        Args: {
          p_email: string
          p_role: Database["public"]["Enums"]["member_role"]
          p_team_id: string
        }
        Returns: string
      }
      admin_change_sport: {
        Args: {
          p_colors: Json
          p_has_gk: boolean
          p_periods_count: number
          p_side_size: number
          p_sport: Database["public"]["Enums"]["sport"]
          p_team_id: string
          p_template: Json
        }
        Returns: undefined
      }
      admin_list_teams: {
        Args: Record<PropertyKey, never>
        Returns: {
          archived_at: string
          assistants: number
          coaches: number
          created_at: string
          id: string
          name: string
          owner_email: string
          owner_id: string
          owner_name: string
          parents: number
          pending: number
          players: number
          sport: Database["public"]["Enums"]["sport"]
        }[]
      }
      admin_list_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          display_name: string
          email: string
          is_platform_admin: boolean
          teams: Json
          user_id: string
        }[]
      }
      approve_guardian_link: {
        Args: { p_approve?: boolean; p_link_id: string }
        Returns: undefined
      }
      approve_member: {
        Args: {
          p_member_id: string
          p_player_ids?: string[]
          p_role: Database["public"]["Enums"]["member_role"]
        }
        Returns: undefined
      }
      archive_player: { Args: { p_player_id: string }; Returns: undefined }
      archive_player_core: { Args: { p_player_id: string }; Returns: undefined }
      award_game_achievement: {
        Args: { p_game_id: string; p_key: string; p_player_id: string }
        Returns: undefined
      }
      award_practice_achievement: {
        Args: { p_key: string; p_player_id: string; p_practice_id: string }
        Returns: undefined
      }
      bench_apply: {
        Args: { p_append: string[]; p_lineup_id: string; p_remove: string[] }
        Returns: undefined
      }
      bench_normalize: { Args: { p_lineup_id: string }; Returns: undefined }
      board_feed: {
        Args: { p_team_id: string }
        Returns: {
          author_id: string
          author_name: string
          body: string
          comments: Json
          created_at: string
          edited_at: string
          id: string
          is_announcement: boolean
        }[]
      }
      board_mark_read: { Args: { p_team_id: string }; Returns: undefined }
      board_unread: { Args: { p_team_id: string }; Returns: boolean }
      can_log_stats: { Args: { p_game_id: string }; Returns: boolean }
      can_rsvp_for: { Args: { p_player_id: string }; Returns: boolean }
      can_see_contact: {
        Args: { p_player_id: string; p_shared: boolean }
        Returns: boolean
      }
      can_see_leaderboard: { Args: { p_team_id: string }; Returns: boolean }
      can_see_player_private: {
        Args: { p_player_id: string }
        Returns: boolean
      }
      can_see_player_stats: { Args: { p_player_id: string }; Returns: boolean }
      can_see_training: { Args: { p_player_id: string }; Returns: boolean }
      can_see_trophies: { Args: { p_player_id: string }; Returns: boolean }
      can_train: { Args: { p_player_id: string }; Returns: boolean }
      can_write_contact: {
        Args: { p_player_id: string; p_user_id: string }
        Returns: boolean
      }
      celebrate_training_milestone: {
        Args: { p_milestone: number; p_player_id: string }
        Returns: undefined
      }
      clear_player_from_plans: {
        Args: { p_player_id: string }
        Returns: undefined
      }
      clear_snack: {
        Args: { p_game_id?: string; p_practice_id?: string }
        Returns: undefined
      }
      clock_bench_swap: {
        Args: { p_a: string; p_b: string; p_game_id: string }
        Returns: undefined
      }
      clock_change_formation: {
        Args: { p_formation_name: string; p_game_id: string; p_slots: Json }
        Returns: undefined
      }
      clock_check_bench: {
        Args: {
          p_game: Omit<
            Database["public"]["Tables"]["games"]["Row"],
            Database["public"]["Tables"]["games"]["ComputedFields"]
          >
          p_player: string
        }
        Returns: undefined
      }
      clock_close_stint: {
        Args: {
          p_at: number
          p_op: string
          p_stint: Omit<
            Database["public"]["Tables"]["stints"]["Row"],
            Database["public"]["Tables"]["stints"]["ComputedFields"]
          >
        }
        Returns: undefined
      }
      clock_elapsed:
        | {
            Args: { p_running_since: string; p_seconds: number }
            Returns: number
          }
        | {
            Args: {
              p_limit: number
              p_running_since: string
              p_seconds: number
            }
            Returns: number
          }
      clock_empty: {
        Args: { p_game_id: string; p_off: string }
        Returns: undefined
      }
      clock_end_period: { Args: { p_game_id: string }; Returns: undefined }
      clock_fill: {
        Args: { p_game_id: string; p_player: string; p_slot: number }
        Returns: undefined
      }
      clock_game: {
        Args: { p_game_id: string }
        Returns: {
          address: string | null
          clock_auto_paused: boolean
          clock_limit: number | null
          clock_period: number
          clock_period_lengths: number[]
          clock_running_since: string | null
          clock_seconds: number
          created_at: string
          finished_at: string | null
          game_date: string
          home_away: Database["public"]["Enums"]["home_away"] | null
          id: string
          keeper_name: string | null
          keeper_user_id: string | null
          location: string | null
          opponent: string
          parent_notes: string | null
          season_id: string
          snack_flagged: boolean
          snack_player_id: string | null
          start_time: string | null
          started_at: string | null
          status: Database["public"]["Enums"]["game_status"]
          team_id: string
          team_name_snapshot: string | null
          updated_at: string
          updated_by: string | null
          vb_first_serve: string | null
          vb_serving: string | null
        }
        SetofOptions: {
          from: "*"
          to: "games"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      clock_limit_for: {
        Args: { p_seconds: number; p_team_id: string }
        Returns: number
      }
      clock_line_change: {
        Args: { p_game_id: string; p_line_id: string }
        Returns: string[]
      }
      clock_new_op: {
        Args: { p_game_id: string; p_kind: string; p_period: number }
        Returns: string
      }
      clock_open_stint: {
        Args: {
          p_at: number
          p_code: string
          p_game_id: string
          p_op: string
          p_period: number
          p_player: string
          p_role: string
          p_slot: number
        }
        Returns: undefined
      }
      clock_open_stint_of: {
        Args: { p_game_id: string; p_player: string }
        Returns: {
          clock_end: number | null
          clock_start: number
          closed_by_op: string | null
          continues: boolean
          created_at: string
          created_by: string | null
          game_id: string
          id: string
          opened_by_op: string | null
          period_index: number
          player_id: string
          position_code: string
          position_role: string
          slot_index: number
          updated_at: string
          updated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "stints"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      clock_pause: { Args: { p_game_id: string }; Returns: undefined }
      clock_reset: { Args: { p_game_id: string }; Returns: undefined }
      clock_set_lineup: {
        Args: { p_formation_name: string; p_game_id: string; p_slots: Json }
        Returns: undefined
      }
      clock_settle: { Args: { p_game_id: string }; Returns: undefined }
      clock_spot: {
        Args: { p_game_id: string; p_period: number; p_slot: number }
        Returns: Record<string, unknown>
      }
      clock_start: { Args: { p_game_id: string }; Returns: undefined }
      clock_sub: {
        Args: { p_game_id: string; p_off: string; p_on: string }
        Returns: undefined
      }
      clock_swap: {
        Args: { p_a: string; p_b: string; p_game_id: string }
        Returns: undefined
      }
      clock_sync_lineup: {
        Args: { p_game_id: string; p_period: number }
        Returns: undefined
      }
      clock_undo: { Args: { p_game_id: string }; Returns: string }
      clock_undo_inner: {
        Args: { p_game_id: string; p_period: number; p_staff: boolean }
        Returns: string
      }
      copy_lineups: {
        Args: { p_from_game: string; p_team_id: string; p_to_game: string }
        Returns: undefined
      }
      create_team: {
        Args: {
          p_colors: Json
          p_has_gk: boolean
          p_name: string
          p_periods_count: number
          p_side_size: number
          p_skill_tests?: Json
          p_sport: Database["public"]["Enums"]["sport"]
          p_template: Json
        }
        Returns: string
      }
      decline_member: { Args: { p_member_id: string }; Returns: undefined }
      default_skill_tests: {
        Args: { p_sport: Database["public"]["Enums"]["sport"] }
        Returns: Json
      }
      default_skill_tests_v1: {
        Args: { p_sport: Database["public"]["Enums"]["sport"] }
        Returns: Json
      }
      delete_drill_attempt: {
        Args: { p_attempt_id: string }
        Returns: undefined
      }
      duplicate_team: {
        Args: { p_name: string; p_owner?: string; p_source: string }
        Returns: string
      }
      email_confirmed: { Args: { p_user_id: string }; Returns: boolean }
      email_key: { Args: { p_email: string }; Returns: string }
      finish_game: { Args: { p_game_id: string }; Returns: undefined }
      formation_changes: {
        Args: { p_game_id: string }
        Returns: {
          clock_seconds: number
          from_formation: string
          period_index: number
          to_formation: string
        }[]
      }
      game_clock: {
        Args: { p_game_id: string }
        Returns: {
          auto_paused: boolean
          clock_seconds: number
          elapsed: number
          limit_seconds: number
          period_index: number
          period_lengths: number[]
          running_since: string
          server_now: string
        }[]
      }
      game_events: {
        Args: { p_game_id: string }
        Returns: {
          assist_player_id: string
          clock_seconds: number
          created_at: string
          created_by: string
          event_type: string
          game_id: string
          hidden: boolean
          id: string
          occurred_at: string
          period_index: number
          points: number
          scorer_player_id: string
          side: Database["public"]["Enums"]["score_side"]
          updated_at: string
          updated_by: string
        }[]
      }
      game_plate_appearances: {
        Args: { p_game_id: string }
        Returns: {
          created_at: string
          created_by: string
          game_id: string
          hidden: boolean
          id: string
          inning: number
          occurred_at: string
          player_id: string
          rbi: number
          result: Database["public"]["Enums"]["pa_result"]
          sequence: number
          updated_at: string
          updated_by: string
        }[]
      }
      game_scores_for: {
        Args: { p_game_ids: string[] }
        Returns: {
          game_id: string
          them: number
          us: number
        }[]
      }
      game_stats: {
        Args: { p_game_id: string }
        Returns: {
          clock_seconds: number
          created_at: string
          created_by: string
          game_id: string
          hidden: boolean
          id: string
          occurred_at: string
          period_index: number
          player_id: string
          stat_type: Database["public"]["Enums"]["stat_type"]
          updated_at: string
          updated_by: string
        }[]
      }
      generate_join_code: { Args: Record<PropertyKey, never>; Returns: string }
      guardian_contact_row: {
        Args: { p_player_id: string; p_user_id: string }
        Returns: undefined
      }
      home_drill_bests: {
        Args: { p_player_id: string }
        Returns: {
          attempts: number
          best_reps: number
          best_seconds: number
          item_id: string
          level: number
        }[]
      }
      home_drill_levels: {
        Args: { p_player_id: string }
        Returns: {
          first_done_on: string
          item_id: string
          level: number
        }[]
      }
      import_legacy_backup: {
        Args: { p_data: Json; p_team_id: string }
        Returns: Json
      }
      is_active_member: { Args: { p_team_id: string }; Returns: boolean }
      is_coach: { Args: { p_team_id: string }; Returns: boolean }
      is_guardian_of: { Args: { p_player_id: string }; Returns: boolean }
      is_linked_to: { Args: { p_player_id: string }; Returns: boolean }
      is_owner: { Args: { p_team_id: string }; Returns: boolean }
      is_platform_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_staff: { Args: { p_team_id: string }; Returns: boolean }
      is_stat_keeper: { Args: { p_team_id: string }; Returns: boolean }
      keep_stats: { Args: { p_game_id: string }; Returns: undefined }
      lineup_of: {
        Args: { p_game_id: string; p_period: number }
        Returns: string
      }
      list_team_members: {
        Args: { p_team_id: string }
        Returns: {
          approved_at: string
          children: Json
          created_at: string
          display_name: string
          email: string
          is_owner: boolean
          is_stat_keeper: boolean
          joined_at: string
          member_id: string
          requested_role: Database["public"]["Enums"]["member_role"]
          role: Database["public"]["Enums"]["member_role"]
          status: Database["public"]["Enums"]["member_status"]
          unlisted: Json
          user_id: string
        }[]
      }
      lookup_invite: { Args: { p_code: string }; Returns: Json }
      lookup_join_code: { Args: { p_code: string }; Returns: Json }
      member_display_name: { Args: { p_user_id: string }; Returns: string }
      member_role_on: {
        Args: { p_team_id: string }
        Returns: Database["public"]["Enums"]["member_role"]
      }
      merge_contacts: {
        Args: { p_drop: string; p_keep: string }
        Returns: undefined
      }
      my_pending_requests: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          member_id: string
          requested_role: Database["public"]["Enums"]["member_role"]
          sport: Database["public"]["Enums"]["sport"]
          team_id: string
          team_name: string
        }[]
      }
      normalize_join_code: { Args: { p_code: string }; Returns: string }
      parents_losing_access: {
        Args: { p_player_ids: string[] }
        Returns: {
          children: string[]
          display_name: string
          user_id: string
        }[]
      }
      phone_digits: { Args: { p_phone: string }; Returns: string }
      player_people: {
        Args: { p_player_id: string }
        Returns: {
          can_edit: boolean
          contact_id: string
          email: string
          in_app: boolean
          link_status: string
          name: string
          phone: string
          relationship: string
          share_with_team: boolean
          user_id: string
        }[]
      }
      player_season_stats: {
        Args: { p_game_id?: string; p_season_id?: string; p_team_id: string }
        Returns: {
          assists: number
          at_bats: number
          doubles: number
          field_goals: number
          fouls: number
          free_throws: number
          games_played: number
          goals: number
          hits: number
          home_runs: number
          name: string
          number: string
          periods_played: number
          plate_appearances: number
          player_id: string
          points: number
          rbi: number
          rebounds: number
          removed: boolean
          runs: number
          seconds_played: number
          steals: number
          stint_periods: number
          strikeouts: number
          three_pointers: number
          triples: number
          walks: number
        }[]
      }
      player_trophies: {
        Args: { p_player_id: string }
        Returns: {
          achievement_key: string
          first_earned_on: string
          last_earned_on: string
          times: number
        }[]
      }
      record_drill_attempt: {
        Args: {
          p_item_id: string
          p_level: number
          p_mode?: Database["public"]["Enums"]["drill_mode"]
          p_player_id: string
          p_reps?: number
          p_request_id?: string
          p_seconds?: number
        }
        Returns: string
      }
      record_join_attempt: {
        Args: { p_code: string; p_uid: string }
        Returns: undefined
      }
      remove_member: { Args: { p_member_id: string }; Returns: undefined }
      request_guardian_link: {
        Args: { p_player_id: string; p_relationship?: string }
        Returns: string
      }
      request_join: {
        Args: {
          p_code: string
          p_phone?: string
          p_player_ids?: string[]
          p_requested_role: Database["public"]["Enums"]["member_role"]
          p_unlisted_child_name?: string
        }
        Returns: Json
      }
      restore_skill_tests: {
        Args: { p_team_id: string; p_tests?: Json }
        Returns: number
      }
      revoke_game_achievement: {
        Args: { p_game_id: string; p_key: string; p_player_id: string }
        Returns: undefined
      }
      revoke_practice_achievement: {
        Args: { p_key: string; p_player_id: string; p_practice_id: string }
        Returns: undefined
      }
      roster_directory: {
        Args: { p_team_id: string }
        Returns: {
          parent_names: string[]
          player_id: string
        }[]
      }
      rotate_join_code: { Args: { p_team_id: string }; Returns: string }
      rsvp_out_for_game: {
        Args: { p_game_id: string; p_player_id: string }
        Returns: boolean
      }
      save_lineups: {
        Args: { p_game_id?: string; p_periods?: Json; p_team_id: string }
        Returns: undefined
      }
      score_event_points: {
        Args: {
          p_event_type: string
          p_sport: Database["public"]["Enums"]["sport"]
        }
        Returns: number
      }
      season_minutes: {
        Args: { p_season_id?: string; p_team_id: string }
        Returns: {
          by_group: Json
          player_id: string
          seconds: number
        }[]
      }
      sees_all_stats: { Args: { p_team_id: string }; Returns: boolean }
      server_time: { Args: Record<PropertyKey, never>; Returns: string }
      set_batting_order: {
        Args: { p_player_ids: string[]; p_team_id: string }
        Returns: undefined
      }
      set_current_season: {
        Args: { p_season_id: string; p_team_id: string }
        Returns: undefined
      }
      set_game_went: {
        Args: { p_game_id: string; p_player_id: string; p_went?: boolean }
        Returns: undefined
      }
      set_home_drill_level: {
        Args: { p_item_id: string; p_level: number; p_player_id: string }
        Returns: undefined
      }
      set_join_enabled: {
        Args: { p_enabled: boolean; p_team_id: string }
        Returns: undefined
      }
      set_library_item_published: {
        Args: { p_item_id: string; p_published: boolean }
        Returns: undefined
      }
      set_member_children: {
        Args: { p_member_id: string; p_player_ids: string[] }
        Returns: undefined
      }
      set_member_role: {
        Args: {
          p_member_id: string
          p_role: Database["public"]["Enums"]["member_role"]
        }
        Returns: undefined
      }
      set_player_available: {
        Args: { p_available: boolean; p_player_id: string }
        Returns: undefined
      }
      set_practice_went: {
        Args: { p_player_id: string; p_practice_id: string; p_went?: boolean }
        Returns: undefined
      }
      set_rsvp: {
        Args: {
          p_game_id?: string
          p_player_id: string
          p_practice_id?: string
          p_status: Database["public"]["Enums"]["rsvp_status"]
        }
        Returns: undefined
      }
      set_skill_test_order: {
        Args: { p_ids: string[]; p_team_id: string }
        Returns: undefined
      }
      set_snack: {
        Args: {
          p_game_id?: string
          p_player_id: string
          p_practice_id?: string
        }
        Returns: undefined
      }
      set_stat_keeper: {
        Args: { p_member_id: string; p_on: boolean }
        Returns: undefined
      }
      snack_cap: { Args: { p_team_id: string }; Returns: number }
      snack_claims: { Args: { p_player_id: string }; Returns: number }
      snack_wanted: {
        Args: { p_kind: string; p_team_id: string }
        Returns: boolean
      }
      snapshot_game_players: {
        Args: { p_game_id: string; p_team_id: string }
        Returns: undefined
      }
      start_game: { Args: { p_game_id: string }; Returns: undefined }
      start_season: {
        Args: {
          p_ends_on?: string
          p_name: string
          p_not_returning?: string[]
          p_starts_on?: string
          p_team_id: string
        }
        Returns: string
      }
      stint_add: {
        Args: {
          p_code: string
          p_end: number
          p_game_id: string
          p_period: number
          p_player: string
          p_start: number
        }
        Returns: string
      }
      stint_check: {
        Args: {
          p_end: number
          p_game_id: string
          p_period: number
          p_player: string
          p_start: number
          p_stint_id: string
        }
        Returns: undefined
      }
      stint_delete: { Args: { p_stint_id: string }; Returns: undefined }
      stint_update: {
        Args: { p_end: number; p_start: number; p_stint_id: string }
        Returns: undefined
      }
      streak_from_days: {
        Args: {
          p_carried?: number
          p_carried_from?: string
          p_days: string[]
          p_today: string
        }
        Returns: {
          current_streak: number
          longest_streak: number
        }[]
      }
      streak_reached_on: {
        Args: {
          p_carried: number
          p_carried_from: string
          p_days: string[]
          p_length: number
          p_today: string
        }
        Returns: string
      }
      sync_team_achievements: {
        Args: { p_team_id: string }
        Returns: undefined
      }
      team_allergy_summary: {
        Args: { p_team_id: string }
        Returns: {
          allergens: string[]
          others: string[]
          unanswered: boolean
        }[]
      }
      team_of_game: { Args: { p_game_id: string }; Returns: string }
      team_of_lineup: { Args: { p_lineup_id: string }; Returns: string }
      team_of_player: { Args: { p_player_id: string }; Returns: string }
      team_of_post: { Args: { p_post_id: string }; Returns: string }
      team_of_skill_test: { Args: { p_test_id: string }; Returns: string }
      team_period_count: { Args: { p_team_id: string }; Returns: number }
      team_places: {
        Args: { p_team_id: string }
        Returns: {
          address: string
          last_used: string
          location: string
          uses: number
        }[]
      }
      team_sheet: {
        Args: { p_team_id: string }
        Returns: {
          birthdate: string
          contacts: Json
          first_name: string
          jersey_number: string
          last_name: string
          player_id: string
          shirt_size: Database["public"]["Enums"]["shirt_size"]
        }[]
      }
      team_today: { Args: { p_team_id: string }; Returns: string }
      team_training_leaderboard: {
        Args: { p_period?: string; p_team_id: string }
        Returns: Json
      }
      training_active_days: { Args: { p_player_id: string }; Returns: string[] }
      training_period: {
        Args: { p_day: string; p_period: string }
        Returns: {
          ends_on: string
          prev_ends_on: string
          prev_starts_on: string
          starts_on: string
        }[]
      }
      training_points: {
        Args: { p_team_id: string }
        Returns: {
          at: string
          done_on: string
          player_id: string
        }[]
      }
      training_streak: {
        Args: { p_player_id: string }
        Returns: {
          celebrate: number
          current_streak: number
          longest_streak: number
          today_counts: boolean
        }[]
      }
      training_streak_counts: {
        Args: { p_player_id: string }
        Returns: {
          current_streak: number
          longest_streak: number
        }[]
      }
      transfer_ownership: {
        Args: { p_team_id: string; p_user_id: string }
        Returns: undefined
      }
      vb_end_set: { Args: { p_game_id: string }; Returns: undefined }
      vb_end_set_inner: { Args: { p_game_id: string }; Returns: undefined }
      vb_game: {
        Args: { p_game_id: string }
        Returns: {
          address: string | null
          clock_auto_paused: boolean
          clock_limit: number | null
          clock_period: number
          clock_period_lengths: number[]
          clock_running_since: string | null
          clock_seconds: number
          created_at: string
          finished_at: string | null
          game_date: string
          home_away: Database["public"]["Enums"]["home_away"] | null
          id: string
          keeper_name: string | null
          keeper_user_id: string | null
          location: string | null
          opponent: string
          parent_notes: string | null
          season_id: string
          snack_flagged: boolean
          snack_player_id: string | null
          start_time: string | null
          started_at: string | null
          status: Database["public"]["Enums"]["game_status"]
          team_id: string
          team_name_snapshot: string | null
          updated_at: string
          updated_by: string | null
          vb_first_serve: string | null
          vb_serving: string | null
        }
        SetofOptions: {
          from: "*"
          to: "games"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      vb_point: {
        Args: { p_game_id: string; p_side: string }
        Returns: undefined
      }
      vb_rotate: { Args: { p_game_id: string }; Returns: undefined }
      vb_rotate_inner: {
        Args: {
          p_at: number
          p_bench: boolean
          p_game_id: string
          p_op: string
          p_period: number
        }
        Returns: undefined
      }
      vb_set_serve: {
        Args: { p_game_id: string; p_side: string }
        Returns: undefined
      }
      vb_set_target: {
        Args: {
          p_set: number
          p_sets: number
          p_team: Omit<
            Database["public"]["Tables"]["teams"]["Row"],
            Database["public"]["Tables"]["teams"]["ComputedFields"]
          >
        }
        Returns: number
      }
      vb_set_won: {
        Args: {
          p_target: number
          p_them: number
          p_us: number
          p_win_by_two: boolean
        }
        Returns: string
      }
      vb_sets_won: {
        Args: { p_game_id: string }
        Returns: Record<string, unknown>
      }
      vb_undo: { Args: { p_game_id: string }; Returns: string }
    }
    Enums: {
      allergy_status: "none" | "has"
      body_side: "left" | "right"
      drill_mode: "parent" | "solo"
      field_view: "persp" | "flat"
      game_status: "upcoming" | "live" | "done"
      guardian_status: "pending" | "approved"
      home_away: "home" | "away" | "neutral"
      member_role: "coach" | "assistant" | "parent"
      member_status: "pending" | "active" | "removed"
      pa_result:
        | "none"
        | "single"
        | "double"
        | "triple"
        | "home_run"
        | "walk"
        | "hit_by_pitch"
        | "strikeout"
        | "out"
        | "sacrifice"
        | "fielders_choice"
        | "reached_on_error"
      parent_stats: "own" | "team"
      position_pref: "preferred" | "can" | "never"
      practice_status: "scheduled" | "cancelled"
      rsvp_setter: "parent" | "coach"
      rsvp_status: "going" | "out" | "none"
      score_side: "us" | "them"
      shirt_size:
        | "YXS"
        | "YS"
        | "YM"
        | "YL"
        | "YXL"
        | "AS"
        | "AM"
        | "AL"
        | "AXL"
      skill_metric: "count" | "time_seconds" | "distance" | "made_of_attempted"
      skill_source: "coach" | "home"
      snack_mode: "off" | "games" | "both"
      sport:
        | "soccer"
        | "baseball"
        | "basketball"
        | "lacrosse"
        | "football"
        | "softball"
        | "volleyball"
        | "hockey"
      stat_type: "rebound" | "assist" | "steal" | "foul"
      theme: "light" | "dark" | "auto"
      time_mode: "periods" | "clock"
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
    Enums: {
      allergy_status: ["none", "has"],
      body_side: ["left", "right"],
      drill_mode: ["parent", "solo"],
      field_view: ["persp", "flat"],
      game_status: ["upcoming", "live", "done"],
      guardian_status: ["pending", "approved"],
      home_away: ["home", "away", "neutral"],
      member_role: ["coach", "assistant", "parent"],
      member_status: ["pending", "active", "removed"],
      pa_result: [
        "none",
        "single",
        "double",
        "triple",
        "home_run",
        "walk",
        "hit_by_pitch",
        "strikeout",
        "out",
        "sacrifice",
        "fielders_choice",
        "reached_on_error",
      ],
      parent_stats: ["own", "team"],
      position_pref: ["preferred", "can", "never"],
      practice_status: ["scheduled", "cancelled"],
      rsvp_setter: ["parent", "coach"],
      rsvp_status: ["going", "out", "none"],
      score_side: ["us", "them"],
      shirt_size: ["YXS", "YS", "YM", "YL", "YXL", "AS", "AM", "AL", "AXL"],
      skill_metric: ["count", "time_seconds", "distance", "made_of_attempted"],
      skill_source: ["coach", "home"],
      snack_mode: ["off", "games", "both"],
      sport: [
        "soccer",
        "baseball",
        "basketball",
        "lacrosse",
        "football",
        "softball",
        "volleyball",
        "hockey",
      ],
      stat_type: ["rebound", "assist", "steal", "foul"],
      theme: ["light", "dark", "auto"],
      time_mode: ["periods", "clock"],
    },
  },
} as const
