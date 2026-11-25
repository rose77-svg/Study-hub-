/*
# Create storage bucket for group resources

1. Storage
- Creates a public bucket named 'group-resources' for storing uploaded files (PDFs, images, videos, documents).
- Sets public read access so group members can view/download resources via the public URL.
- Allows authenticated users to upload files to any path within the bucket.

2. Security
- Public read: anyone with the URL can view a resource (resources are shared within groups).
- Authenticated upload: only signed-in users can upload files.
*/

INSERT INTO storage.buckets (id, name, public)
VALUES ('group-resources', 'group-resources', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "resource_read_public" ON storage.objects;
CREATE POLICY "resource_read_public"
ON storage.objects FOR SELECT
TO anon, authenticated
USING (bucket_id = 'group-resources');

DROP POLICY IF EXISTS "resource_upload_authenticated" ON storage.objects;
CREATE POLICY "resource_upload_authenticated"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'group-resources');

DROP POLICY IF EXISTS "resource_update_owner" ON storage.objects;
CREATE POLICY "resource_update_owner"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'group-resources' AND owner = auth.uid())
WITH CHECK (bucket_id = 'group-resources' AND owner = auth.uid());

DROP POLICY IF EXISTS "resource_delete_owner" ON storage.objects;
CREATE POLICY "resource_delete_owner"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'group-resources' AND owner = auth.uid());
