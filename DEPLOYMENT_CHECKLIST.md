# Evergrove release checklist

- [ ] Confirm site title, brand and domain.
- [ ] Create a fresh Supabase project for this app.
- [ ] Run the SQL migration once.
- [ ] Configure Supabase email sign-in and allowed redirect URLs.
- [ ] Add the Supabase URL and public/anon key to `src/config.js`.
- [ ] Deploy the static site over HTTPS.
- [ ] Test create-grove, magic-link return, guest invite, gift reveal and owner-only gallery with separate browser sessions.
- [ ] Confirm storage buckets remain private and RLS policies are enabled.
- [ ] Configure and test VAPID push only when reminders are desired.
- [ ] Do not publish the Supabase service-role key or VAPID private key in frontend files.
