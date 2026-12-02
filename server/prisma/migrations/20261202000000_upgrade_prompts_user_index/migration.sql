-- Task 4（性能）：单列索引升级为复合索引 (user_id, created_at DESC)
-- 左前缀原则：复合索引照样服务"只按 user_id 查"的旧场景，
-- 同时把 ORDER BY created_at DESC 的排序步骤也吃进索引里
DROP INDEX "prompts_user_id_idx";
CREATE INDEX "prompts_user_id_created_at_idx" ON "prompts"("user_id", "created_at" DESC);
