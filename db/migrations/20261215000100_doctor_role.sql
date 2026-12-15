-- The doctor is the only role that can sign sick notes and prescriptions.
-- A migration of its own: Postgres cannot use a new enum value in the same
-- transaction that adds it.

alter type public.app_role add value if not exists 'doctor';
