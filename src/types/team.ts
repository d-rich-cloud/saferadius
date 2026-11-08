export type TeamRole = 'owner' | 'admin' | 'member';

export type Team = {
  id: string;
  name: string;
  invite_code: string;
  invite_code_rotated_at?: string | null;
  created_by?: string | null;
  created_at: string;
  /** Shared designation. Null when the team has no asset. */
  asset_user_id?: string | null;
};

export type TeamMember = {
  team_id: string;
  user_id: string;
  role: TeamRole;
  joined_at: string;
  profiles?: {
    display_name?: string | null;
    avatar_url?: string | null;
  } | null;
};

export type Profile = {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
  created_at?: string;
  updated_at?: string;
};

export type MessageKind = 'text' | 'incident_card' | 'service_card' | 'system';

export type TeamMessage = {
  id: string;
  team_id: string;
  sender_id: string | null;
  body: string;
  kind: MessageKind;
  payload: Record<string, unknown>;
  client_id: string | null;
  created_at: string;
  edited_at: string | null;
  deleted_at: string | null;
  /** Local-only optimistic state */
  _status?: 'pending' | 'failed' | 'sent';
};

export type TeamLocation = {
  team_id: string;
  user_id: string;
  latitude: number;
  longitude: number;
  accuracy_m?: number | null;
  updated_at: string;
  sharing_until?: string | null;
};

export type NotificationSettings = {
  user_id: string;
  push_enabled: boolean;
  chat_enabled: boolean;
  urgent_reports_enabled: boolean;
  muted_team_ids: string[];
};
