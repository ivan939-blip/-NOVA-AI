-- Apply in the NOVA Supabase SQL editor. This bucket must remain private.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('nova-gallery-backups','nova-gallery-backups',false,6291456,array['application/json'])
on conflict (id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "NOVA gallery backup owner read" on storage.objects;
create policy "NOVA gallery backup owner read" on storage.objects for select to authenticated
using (bucket_id='nova-gallery-backups' and (storage.foldername(name))[1]=(select auth.uid())::text);

drop policy if exists "NOVA gallery backup owner insert" on storage.objects;
create policy "NOVA gallery backup owner insert" on storage.objects for insert to authenticated
with check (bucket_id='nova-gallery-backups' and (storage.foldername(name))[1]=(select auth.uid())::text and array_length(storage.foldername(name),1)=1 and storage.extension(name)='json');

drop policy if exists "NOVA gallery backup owner delete" on storage.objects;
create policy "NOVA gallery backup owner delete" on storage.objects for delete to authenticated
using (bucket_id='nova-gallery-backups' and (storage.foldername(name))[1]=(select auth.uid())::text);
-- No update policy: existing backups cannot be overwritten by this feature.
