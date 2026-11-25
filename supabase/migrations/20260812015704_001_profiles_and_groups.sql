/*
# Profiles, Study Groups, and Membership

1. New Tables
- `profiles`: extended student info linked to auth.users (id, full_name, avatar_url, bio, semester, major, subjects, created_at). subjects is a text array of subjects/courses of interest.
- `study_groups`: collaborative study groups (id, name, description, subject, course_code, semester, cover_image_url, join_policy [open|request], creator_id, created_at).
- `group_members`: membership join table (id, group_id, user_id, role [creator|member], status [active|pending], joined_at). A user has one active membership row per group.
- `group_join_requests`: pending requests for request-to-join groups (id, group_id, user_id, message, status [pending|accepted|rejected], created_at).

2. Security
- Enable RLS on all tables.
- profiles: each authenticated user reads/updates only their own profile. SELECT open to authenticated (so members can see each other) but UPDATE is owner-only.
- study_groups: any authenticated user can view groups; only the creator can update or delete.
- group_members: members can view memberships for groups they can see; inserts are self-service (a user joins for themselves); creators can delete members from their groups; a user can delete their own membership (leave).
- group_join_requests: users can create/view their own requests; group creators can view and update (accept/reject) requests for their groups.

3. Notes
- owner columns default to auth.uid() so client inserts that omit user_id still satisfy RLS.
- group_members.role defaults to 'member'; creators get 'creator' role when the group is created (handled client-side insert).
*/

CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  avatar_url text,
  bio text DEFAULT '',
  semester text DEFAULT '',
  major text DEFAULT '',
  subjects text[] DEFAULT '{}',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "profiles_select_authenticated" ON profiles;
CREATE POLICY "profiles_select_authenticated"
  ON profiles FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "profiles_update_own" ON profiles;
CREATE POLICY "profiles_update_own"
  ON profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_insert_own" ON profiles;
CREATE POLICY "profiles_insert_own"
  ON profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);

CREATE TABLE IF NOT EXISTS study_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text DEFAULT '',
  subject text DEFAULT '',
  course_code text DEFAULT '',
  semester text DEFAULT '',
  cover_image_url text,
  join_policy text NOT NULL DEFAULT 'open' CHECK (join_policy IN ('open','request')),
  creator_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE study_groups ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "groups_select_all" ON study_groups;
CREATE POLICY "groups_select_all"
  ON study_groups FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "groups_insert_own" ON study_groups;
CREATE POLICY "groups_insert_own"
  ON study_groups FOR INSERT TO authenticated WITH CHECK (auth.uid() = creator_id);

DROP POLICY IF EXISTS "groups_update_creator" ON study_groups;
CREATE POLICY "groups_update_creator"
  ON study_groups FOR UPDATE TO authenticated USING (auth.uid() = creator_id) WITH CHECK (auth.uid() = creator_id);

DROP POLICY IF EXISTS "groups_delete_creator" ON study_groups;
CREATE POLICY "groups_delete_creator"
  ON study_groups FOR DELETE TO authenticated USING (auth.uid() = creator_id);

CREATE TABLE IF NOT EXISTS group_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES study_groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('creator','member')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','pending')),
  joined_at timestamptz DEFAULT now(),
  UNIQUE (group_id, user_id)
);

ALTER TABLE group_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "members_select_visible" ON group_members;
CREATE POLICY "members_select_visible"
  ON group_members FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "members_insert_self" ON group_members;
CREATE POLICY "members_insert_self"
  ON group_members FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "members_update_self_or_creator" ON group_members;
CREATE POLICY "members_update_self_or_creator"
  ON group_members FOR UPDATE TO authenticated
  USING (auth.uid() = user_id OR EXISTS (SELECT 1 FROM study_groups sg WHERE sg.id = group_members.group_id AND sg.creator_id = auth.uid()))
  WITH CHECK (auth.uid() = user_id OR EXISTS (SELECT 1 FROM study_groups sg WHERE sg.id = group_members.group_id AND sg.creator_id = auth.uid()));

DROP POLICY IF EXISTS "members_delete_self_or_creator" ON group_members;
CREATE POLICY "members_delete_self_or_creator"
  ON group_members FOR DELETE TO authenticated
  USING (auth.uid() = user_id OR EXISTS (SELECT 1 FROM study_groups sg WHERE sg.id = group_members.group_id AND sg.creator_id = auth.uid()));

CREATE TABLE IF NOT EXISTS group_join_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES study_groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  message text DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','rejected')),
  created_at timestamptz DEFAULT now(),
  UNIQUE (group_id, user_id)
);

ALTER TABLE group_join_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "join_requests_select_self_or_creator" ON group_join_requests;
CREATE POLICY "join_requests_select_self_or_creator"
  ON group_join_requests FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR EXISTS (SELECT 1 FROM study_groups sg WHERE sg.id = group_join_requests.group_id AND sg.creator_id = auth.uid()));

DROP POLICY IF EXISTS "join_requests_insert_self" ON group_join_requests;
CREATE POLICY "join_requests_insert_self"
  ON group_join_requests FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "join_requests_update_creator" ON group_join_requests;
CREATE POLICY "join_requests_update_creator"
  ON group_join_requests FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM study_groups sg WHERE sg.id = group_join_requests.group_id AND sg.creator_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM study_groups sg WHERE sg.id = group_join_requests.group_id AND sg.creator_id = auth.uid()));

CREATE INDEX IF NOT EXISTS idx_group_members_group ON group_members(group_id);
CREATE INDEX IF NOT EXISTS idx_group_members_user ON group_members(user_id);
CREATE INDEX IF NOT EXISTS idx_study_groups_subject ON study_groups(subject);
CREATE INDEX IF NOT EXISTS idx_join_requests_group ON group_join_requests(group_id);
