/*
# Wiki, Whiteboards, Quizzes, Sessions, Polls, Activity

1. New Tables
- `wiki_articles`: student-driven knowledge wiki (id, group_id, author_id, title, slug, content, subject, parent_id (for hierarchies), created_at, updated_at).
- `wiki_revisions`: full edit history for wiki articles (id, article_id, author_id, content, edited_at). Allows tracking and reverting changes.
- `whiteboards`: shared virtual boards per group (id, group_id, name, created_by, created_at, updated_at).
- `whiteboard_shapes`: shapes on a whiteboard (id, whiteboard_id, user_id, shape_type [rect|ellipse|line|text|sticky|image], props jsonb, created_at, updated_at). props stores x,y,width,height,fill,stroke,text,points,etc.
- `quizzes`: student-made quizzes (id, group_id, creator_id, title, description, subject, created_at).
- `quiz_questions`: questions in a quiz (id, quiz_id, type [multiple_choice|true_false|short_answer], question text, options jsonb (array of strings), correct_answer text, points int default 1).
- `quiz_attempts`: a student's attempt at a quiz (id, quiz_id, user_id, answers jsonb, score int, total int, created_at).
- `study_sessions`: scheduled study/video sessions (id, group_id, creator_id, title, description, scheduled_at timestamptz, duration_min int, meeting_url text, created_at).
- `session_rsvps`: RSVP to a session (id, session_id, user_id, status [going|maybe|not_going], created_at).
- `polls`: polls in a group (id, group_id, creator_id, question, options jsonb (array of {id,text}), closes_at timestamptz, created_at).
- `poll_votes`: votes on a poll (id, poll_id, user_id, option_id int, created_at, UNIQUE poll_id+user_id).
- `activity_feed`: aggregated activity events (id, group_id, user_id, type, entity_id, metadata jsonb, created_at). type is e.g. 'resource_added','session_scheduled','forum_post','wiki_edit','quiz_created','member_joined'.

2. Security
- Enable RLS on all tables.
- All tables: SELECT open to authenticated (groups are visible). INSERT requires group membership. UPDATE/DELETE restricted to author/creator.
- quiz_attempts: a user can view all attempts in a group but only insert their own; only the attempt owner can view their own answers for scoring — simplified: any authenticated can view (for leaderboards we expose score only).
- poll_votes: any authenticated can view; a user can only insert their own vote; delete not needed (unique constraint prevents double voting).
- session_rsvps: any authenticated can view; self-service insert/update for own RSVP.
- activity_feed: insert via service role from triggers or client; select open to authenticated.

3. Notes
- whiteboard_shapes.props is jsonb for flexible shape properties.
- quiz_questions.options is jsonb array of answer choices.
- quiz_attempts.answers is jsonb mapping question_id -> user's answer.
*/

CREATE TABLE IF NOT EXISTS wiki_articles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES study_groups(id) ON DELETE CASCADE,
  author_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  slug text NOT NULL,
  content text DEFAULT '',
  subject text DEFAULT '',
  parent_id uuid REFERENCES wiki_articles(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE wiki_articles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "wiki_select_authenticated" ON wiki_articles;
CREATE POLICY "wiki_select_authenticated"
  ON wiki_articles FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "wiki_insert_member" ON wiki_articles;
CREATE POLICY "wiki_insert_member"
  ON wiki_articles FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM group_members gm WHERE gm.group_id = wiki_articles.group_id AND gm.user_id = auth.uid() AND gm.status = 'active'));

DROP POLICY IF EXISTS "wiki_update_member" ON wiki_articles;
CREATE POLICY "wiki_update_member"
  ON wiki_articles FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM group_members gm WHERE gm.group_id = wiki_articles.group_id AND gm.user_id = auth.uid() AND gm.status = 'active'))
  WITH CHECK (EXISTS (SELECT 1 FROM group_members gm WHERE gm.group_id = wiki_articles.group_id AND gm.user_id = auth.uid() AND gm.status = 'active'));

DROP POLICY IF EXISTS "wiki_delete_author" ON wiki_articles;
CREATE POLICY "wiki_delete_author"
  ON wiki_articles FOR DELETE TO authenticated USING (auth.uid() = author_id);

CREATE TABLE IF NOT EXISTS wiki_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id uuid NOT NULL REFERENCES wiki_articles(id) ON DELETE CASCADE,
  author_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  content text DEFAULT '',
  edited_at timestamptz DEFAULT now()
);

ALTER TABLE wiki_revisions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "revisions_select_authenticated" ON wiki_revisions;
CREATE POLICY "revisions_select_authenticated"
  ON wiki_revisions FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "revisions_insert_member" ON wiki_revisions;
CREATE POLICY "revisions_insert_member"
  ON wiki_revisions FOR INSERT TO authenticated WITH CHECK (auth.uid() = author_id);

CREATE TABLE IF NOT EXISTS whiteboards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES study_groups(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT 'Untitled Board',
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE whiteboards ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "whiteboards_select_authenticated" ON whiteboards;
CREATE POLICY "whiteboards_select_authenticated"
  ON whiteboards FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "whiteboards_insert_member" ON whiteboards;
CREATE POLICY "whiteboards_insert_member"
  ON whiteboards FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM group_members gm WHERE gm.group_id = whiteboards.group_id AND gm.user_id = auth.uid() AND gm.status = 'active'));

DROP POLICY IF EXISTS "whiteboards_update_creator" ON whiteboards;
CREATE POLICY "whiteboards_update_creator"
  ON whiteboards FOR UPDATE TO authenticated USING (auth.uid() = created_by) WITH CHECK (auth.uid() = created_by);

DROP POLICY IF EXISTS "whiteboards_delete_creator" ON whiteboards;
CREATE POLICY "whiteboards_delete_creator"
  ON whiteboards FOR DELETE TO authenticated USING (auth.uid() = created_by);

CREATE TABLE IF NOT EXISTS whiteboard_shapes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  whiteboard_id uuid NOT NULL REFERENCES whiteboards(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  shape_type text NOT NULL CHECK (shape_type IN ('rect','ellipse','line','text','sticky','image')),
  props jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE whiteboard_shapes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "shapes_select_authenticated" ON whiteboard_shapes;
CREATE POLICY "shapes_select_authenticated"
  ON whiteboard_shapes FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "shapes_insert_member" ON whiteboard_shapes;
CREATE POLICY "shapes_insert_member"
  ON whiteboard_shapes FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM whiteboards w JOIN group_members gm ON gm.group_id = w.group_id WHERE w.id = whiteboard_shapes.whiteboard_id AND gm.user_id = auth.uid() AND gm.status = 'active'));

DROP POLICY IF EXISTS "shapes_update_author" ON whiteboard_shapes;
CREATE POLICY "shapes_update_author"
  ON whiteboard_shapes FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "shapes_delete_author" ON whiteboard_shapes;
CREATE POLICY "shapes_delete_author"
  ON whiteboard_shapes FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS quizzes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES study_groups(id) ON DELETE CASCADE,
  creator_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text DEFAULT '',
  subject text DEFAULT '',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE quizzes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "quizzes_select_authenticated" ON quizzes;
CREATE POLICY "quizzes_select_authenticated"
  ON quizzes FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "quizzes_insert_member" ON quizzes;
CREATE POLICY "quizzes_insert_member"
  ON quizzes FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM group_members gm WHERE gm.group_id = quizzes.group_id AND gm.user_id = auth.uid() AND gm.status = 'active'));

DROP POLICY IF EXISTS "quizzes_update_creator" ON quizzes;
CREATE POLICY "quizzes_update_creator"
  ON quizzes FOR UPDATE TO authenticated USING (auth.uid() = creator_id) WITH CHECK (auth.uid() = creator_id);

DROP POLICY IF EXISTS "quizzes_delete_creator" ON quizzes;
CREATE POLICY "quizzes_delete_creator"
  ON quizzes FOR DELETE TO authenticated USING (auth.uid() = creator_id);

CREATE TABLE IF NOT EXISTS quiz_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id uuid NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('multiple_choice','true_false','short_answer')),
  question text NOT NULL,
  options jsonb DEFAULT '[]',
  correct_answer text NOT NULL DEFAULT '',
  points int NOT NULL DEFAULT 1
);

ALTER TABLE quiz_questions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "questions_select_authenticated" ON quiz_questions;
CREATE POLICY "questions_select_authenticated"
  ON quiz_questions FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "questions_insert_member" ON quiz_questions;
CREATE POLICY "questions_insert_member"
  ON quiz_questions FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM quizzes q JOIN group_members gm ON gm.group_id = q.group_id WHERE q.id = quiz_questions.quiz_id AND gm.user_id = auth.uid() AND gm.status = 'active'));

DROP POLICY IF EXISTS "questions_update_creator" ON quiz_questions;
CREATE POLICY "questions_update_creator"
  ON quiz_questions FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM quizzes q WHERE q.id = quiz_questions.quiz_id AND q.creator_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM quizzes q WHERE q.id = quiz_questions.quiz_id AND q.creator_id = auth.uid()));

DROP POLICY IF EXISTS "questions_delete_creator" ON quiz_questions;
CREATE POLICY "questions_delete_creator"
  ON quiz_questions FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM quizzes q WHERE q.id = quiz_questions.quiz_id AND q.creator_id = auth.uid()));

CREATE TABLE IF NOT EXISTS quiz_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id uuid NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  answers jsonb NOT NULL DEFAULT '{}',
  score int NOT NULL DEFAULT 0,
  total int NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE quiz_attempts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "attempts_select_authenticated" ON quiz_attempts;
CREATE POLICY "attempts_select_authenticated"
  ON quiz_attempts FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "attempts_insert_self" ON quiz_attempts;
CREATE POLICY "attempts_insert_self"
  ON quiz_attempts FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS study_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES study_groups(id) ON DELETE CASCADE,
  creator_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text DEFAULT '',
  scheduled_at timestamptz NOT NULL,
  duration_min int NOT NULL DEFAULT 60,
  meeting_url text DEFAULT '',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE study_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "sessions_select_authenticated" ON study_sessions;
CREATE POLICY "sessions_select_authenticated"
  ON study_sessions FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "sessions_insert_member" ON study_sessions;
CREATE POLICY "sessions_insert_member"
  ON study_sessions FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM group_members gm WHERE gm.group_id = study_sessions.group_id AND gm.user_id = auth.uid() AND gm.status = 'active'));

DROP POLICY IF EXISTS "sessions_update_creator" ON study_sessions;
CREATE POLICY "sessions_update_creator"
  ON study_sessions FOR UPDATE TO authenticated USING (auth.uid() = creator_id) WITH CHECK (auth.uid() = creator_id);

DROP POLICY IF EXISTS "sessions_delete_creator" ON study_sessions;
CREATE POLICY "sessions_delete_creator"
  ON study_sessions FOR DELETE TO authenticated USING (auth.uid() = creator_id);

CREATE TABLE IF NOT EXISTS session_rsvps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES study_sessions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'going' CHECK (status IN ('going','maybe','not_going')),
  created_at timestamptz DEFAULT now(),
  UNIQUE (session_id, user_id)
);

ALTER TABLE session_rsvps ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "rsvps_select_authenticated" ON session_rsvps;
CREATE POLICY "rsvps_select_authenticated"
  ON session_rsvps FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "rsvps_insert_self" ON session_rsvps;
CREATE POLICY "rsvps_insert_self"
  ON session_rsvps FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "rsvps_update_self" ON session_rsvps;
CREATE POLICY "rsvps_update_self"
  ON session_rsvps FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS polls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES study_groups(id) ON DELETE CASCADE,
  creator_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  question text NOT NULL,
  options jsonb NOT NULL DEFAULT '[]',
  closes_at timestamptz,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE polls ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "polls_select_authenticated" ON polls;
CREATE POLICY "polls_select_authenticated"
  ON polls FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "polls_insert_member" ON polls;
CREATE POLICY "polls_insert_member"
  ON polls FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM group_members gm WHERE gm.group_id = polls.group_id AND gm.user_id = auth.uid() AND gm.status = 'active'));

DROP POLICY IF EXISTS "polls_update_creator" ON polls;
CREATE POLICY "polls_update_creator"
  ON polls FOR UPDATE TO authenticated USING (auth.uid() = creator_id) WITH CHECK (auth.uid() = creator_id);

DROP POLICY IF EXISTS "polls_delete_creator" ON polls;
CREATE POLICY "polls_delete_creator"
  ON polls FOR DELETE TO authenticated USING (auth.uid() = creator_id);

CREATE TABLE IF NOT EXISTS poll_votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id uuid NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  option_id int NOT NULL,
  created_at timestamptz DEFAULT now(),
  UNIQUE (poll_id, user_id)
);

ALTER TABLE poll_votes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "votes_select_authenticated" ON poll_votes;
CREATE POLICY "votes_select_authenticated"
  ON poll_votes FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "votes_insert_self" ON poll_votes;
CREATE POLICY "votes_insert_self"
  ON poll_votes FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "votes_update_self" ON poll_votes;
CREATE POLICY "votes_update_self"
  ON poll_votes FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS activity_feed (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES study_groups(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  type text NOT NULL,
  entity_id uuid,
  metadata jsonb DEFAULT '{}',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE activity_feed ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "activity_select_authenticated" ON activity_feed;
CREATE POLICY "activity_select_authenticated"
  ON activity_feed FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "activity_insert_member" ON activity_feed;
CREATE POLICY "activity_insert_member"
  ON activity_feed FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM group_members gm WHERE gm.group_id = activity_feed.group_id AND gm.user_id = auth.uid() AND gm.status = 'active'));

CREATE INDEX IF NOT EXISTS idx_wiki_group ON wiki_articles(group_id);
CREATE INDEX IF NOT EXISTS idx_wiki_revisions_article ON wiki_revisions(article_id);
CREATE INDEX IF NOT EXISTS idx_whiteboards_group ON whiteboards(group_id);
CREATE INDEX IF NOT EXISTS idx_shapes_whiteboard ON whiteboard_shapes(whiteboard_id);
CREATE INDEX IF NOT EXISTS idx_quizzes_group ON quizzes(group_id);
CREATE INDEX IF NOT EXISTS idx_questions_quiz ON quiz_questions(quiz_id);
CREATE INDEX IF NOT EXISTS idx_attempts_quiz ON quiz_attempts(quiz_id);
CREATE INDEX IF NOT EXISTS idx_sessions_group ON study_sessions(group_id);
CREATE INDEX IF NOT EXISTS idx_sessions_scheduled ON study_sessions(scheduled_at);
CREATE INDEX IF NOT EXISTS idx_rsvps_session ON session_rsvps(session_id);
CREATE INDEX IF NOT EXISTS idx_polls_group ON polls(group_id);
CREATE INDEX IF NOT EXISTS idx_votes_poll ON poll_votes(poll_id);
CREATE INDEX IF NOT EXISTS idx_activity_group ON activity_feed(group_id);
CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_feed(created_at desc);
