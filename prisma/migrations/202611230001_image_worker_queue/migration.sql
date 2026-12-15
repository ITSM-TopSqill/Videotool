-- The image worker may claim queue metadata only. Application data remains
-- inaccessible to this role; the worker loads content through tenant-scoped
-- application transactions using the job's existing requester identity.
CREATE POLICY "image_generation_jobs_worker_queue" ON "image_generation_jobs"
  FOR ALL USING (current_user = 'uas_image_worker')
  WITH CHECK (current_user = 'uas_image_worker');
