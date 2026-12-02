-- Seconds a person took from opening the signup form to creating their workspace.
-- Additive and nullable: existing users are unaffected.
ALTER TABLE "users" ADD COLUMN "signupSeconds" INTEGER;
