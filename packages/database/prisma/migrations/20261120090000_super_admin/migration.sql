-- Two staff levels: a platform admin (PLATFORM_ADMIN) and a super admin, who is a
-- PLATFORM_ADMIN that can also manage the staff list. A flag instead of a new
-- enum value keeps every existing "is staff" check, and the access_requests
-- trigger, working unchanged.
ALTER TABLE "users" ADD COLUMN "isSuperAdmin" BOOLEAN NOT NULL DEFAULT false;

-- Only staff can be super admins, so removing someone's staff role can never
-- leave a merchant account with the flag still set.
ALTER TABLE "users" ADD CONSTRAINT "users_super_admin_is_staff"
  CHECK (NOT "isSuperAdmin" OR "platformRole" = 'PLATFORM_ADMIN');
