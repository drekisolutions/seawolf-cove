-- 0004: photos on reviews (the /leave-a-review page).
--
-- Run this in the Supabase SQL editor (project "seawolf-cove") BEFORE deploying the review page,
-- or reviews that include photos can't be saved. Reviews without photos work either way.
--
-- Photos go in a PRIVATE bucket. The site uploads them with one-time signed URLs and only makes
-- a short-lived link for photos on reviews you have approved, so a pending review's photos are
-- never public.

alter table public.reviews add column if not exists photos text[] not null default '{}';

-- 5 MB per photo; the page shrinks every photo to about 1600 px JPEG in the browser first.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('review-photos', 'review-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- No public policies. The owner (see 0003) can open photos to moderate them.
create policy "owner reads review photos bucket" on storage.objects for select to authenticated
  using (bucket_id = 'review-photos' and (select public.is_shop_owner()));
