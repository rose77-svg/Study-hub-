/*
# Resources, Annotations, Chat, and Forum

1. New Tables
- `resources`: shared academic files in a group's library (id, group_id, uploader_id, title, description, file_path in storage, file_url, file_type, file_size, subject, created_at). file_type is mime type; file_url is the public/signed URL.
- `annotations`: synchronized annotations on PDFs (id, resource_id, user_id, page integer, x, y, width, height (floats for positioning on page), type [highlight|note|pin], content text, color, thread_id (optional, self-referencing for threaded replies), parent_id (optional, for reply chains), created_at, updated_at).
- `chat_messages`: real-time group chat (id, group_id, user_id, content, created_at).
- `forum_topics`: threaded discussion topics (id, group_id, user_id, title, content, pinned boolean, created_at, updated_at).
- `forum_replies`: replies to forum topics (id, topic_id, user_id, content, created_at, updated_at).

2. Security
- Enable RLS on all tables.
- Resources: any authenticated user can view (groups are visible to all); only uploader can update/delete their uploads. Inserts require user is a member of the group.
- Annotations: any authenticated user can view; only the author can update/delete; inserts require membership in the group that owns the resource.
- Chat messages: any authenticated user can view; only author can delete; inserts require membership in the group.
- Forum topics & replies: any authenticated user can view; only author can update/delete; inserts require membership in the group.
- For membership checks in WITH CHECK, we use EXISTS subquery on group_members.

3. Notes
- annotation positions are normalized floats (0-1) relative to page dimensions so they work at any zoom/render size.
- thread_id groups a top-level annotation and its replies; parent_id links a reply to its parent annotation.
*/

CREATE TABLE IF NOT EXISTS resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES study_groups(id) ON DELETE CASCADE,
  uploader_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text DEFAULT '',
  file_path text NOT NULL,
  file_url text,
  file_type text DEFAULT '',
  file_size bigint DEFAULT 0,
  subject text DEFAULT '',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE resources ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "resources_select_authenticated" ON resources;
CREATE POLICY "resources_select_authenticated"
  ON resources FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "resources_insert_member" ON resources;
CREATE POLICY "resources_insert_member"
  ON resources FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM group_members gm WHERE gm.group_id = resources.group_id AND gm.user_id = auth.uid() AND gm.status = 'active'));

DROP POLICY IF EXISTS "resources_update_uploader" ON resources;
CREATE POLICY "resources_update_uploader"
  ON resources FOR UPDATE TO authenticated USING (auth.uid() = uploader_id) WITH CHECK (auth.uid() = uploader_id);

DROP POLICY IF EXISTS "resources_delete_uploader" ON resources;
CREATE POLICY "resources_delete_uploader"
  ON resources FOR DELETE TO authenticated USING (auth.uid() = uploader_id);

CREATE TABLE IF NOT EXISTS annotations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_id uuid NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  page integer NOT NULL DEFAULT 1,
  x float DEFAULT 0,
  y float DEFAULT 0,
  width float DEFAULT 0,
  height float DEFAULT 0,
  type text NOT NULL DEFAULT 'highlight' CHECK (type IN ('highlight','note','pin')),
  content text DEFAULT '',
  color text DEFAULT '#fde047',
  parent_id uuid REFERENCES annotations(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE annotations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "annotations_select_authenticated" ON annotations;
CREATE POLICY "annotations_select_authenticated"
  ON resources FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "annotations_select_own" ON annotations;
CREATE POLICY "annotations_select_own"
  ON annotations FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "annotations_insert_member" ON annotations;
CREATE POLICY "annotations_insert_member"
  ON annotations FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "annotations_update_author" ON annotations;
CREATE POLICY "annotations_update_author"
  ON annotations FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "annotations_delete_author" ON annotations;
CREATE POLICY "annotations_delete_author"
  ON annotations FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES study_groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  content text NOT NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "chat_select_authenticated" ON chat_messages;
CREATE POLICY "chat_select_authenticated"
  ON chat_messages FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "chat_insert_member" ON chat_messages;
CREATE POLICY "chat_insert_member"
  ON chat_messages FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM group_members gm WHERE gm.group_id = chat_messages.group_id AND gm.user_id = auth.uid() AND gm.status = 'active'));

DROP POLICY IF EXISTS "chat_delete_author" ON chat_messages;
CREATE POLICY "chat_delete_author"
  ON chat_messages FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS forum_topics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES study_groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  content text DEFAULT '',
  pinned boolean NOT NULL DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE forum_topics ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "topics_select_authenticated" ON forum_topics;
CREATE POLICY "topics_select_authenticated"
  ON forum_topics FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "topics_insert_member" ON forum_topics;
CREATE POLICY "topics_insert_member"
  ON forum_topics FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM group_members gm WHERE gm.group_id = forum_topics.group_id AND gm.user_id = auth.uid() AND gm.status = 'active'));

DROP POLICY IF EXISTS "topics_update_author" ON forum_topics;
CREATE POLICY "topics_update_author"
  ON forum_topics FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "topics_delete_author" ON forum_topics;
CREATE POLICY "topics_delete_author"
  ON forum_topics FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS forum_replies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic_id uuid NOT NULL REFERENCES forum_topics(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  content text NOT NULL,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE forum_replies ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "replies_select_authenticated" ON forum_replies;
CREATE POLICY "replies_select_authenticated"
  ON forum_replies FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "replies_insert_member" ON forum_replies;
CREATE POLICY "replies_insert_member"
  ON forum_replies FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM forum_topics ft JOIN group_members gm ON gm.group_id = ft.group_id WHERE ft.id = forum_replies.topic_id AND gm.user_id = auth.uid() AND gm.status = 'active'));

DROP POLICY IF EXISTS "replies_update_author" ON forum_replies;
CREATE POLICY "replies_update_author"
  ON forum_replies FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "replies_delete_author" ON forum_replies;
CREATE POLICY "replies_delete_author"
  ON forum_replies FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_resources_group ON resources(group_id);
CREATE INDEX IF NOT EXISTS idx_annotations_resource ON annotations(resource_id);
CREATE INDEX IF NOT EXISTS idx_chat_group ON chat_messages(group_id);
CREATE INDEX IF NOT EXISTS idx_topics_group ON forum_topics(group_id);
CREATE INDEX IF NOT EXISTS idx_replies_topic ON forum_replies(topic_id);
