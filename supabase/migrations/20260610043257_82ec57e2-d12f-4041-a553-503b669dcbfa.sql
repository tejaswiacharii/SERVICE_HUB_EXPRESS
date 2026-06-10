
CREATE POLICY "Users read own request images" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'service-request-images' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users upload own request images" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'service-request-images' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users delete own request images" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'service-request-images' AND auth.uid()::text = (storage.foldername(name))[1]);
