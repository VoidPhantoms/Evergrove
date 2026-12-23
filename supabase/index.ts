// Optional web-push delivery after a guest gift is saved.
// Required Supabase secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: corsHeaders });

  try {
    const { gift_id } = await req.json();
    if (typeof gift_id !== 'string' || gift_id.length > 64) throw new Error('Invalid gift reference.');

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const publicKey = Deno.env.get('VAPID_PUBLIC_KEY')!;
    const privateKey = Deno.env.get('VAPID_PRIVATE_KEY')!;
    const subject = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:hello@evergrove.app';
    if (!supabaseUrl || !serviceKey || !publicKey || !privateKey) throw new Error('Push service is not configured.');

    const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
    const { data: gift, error: giftError } = await admin
      .from('gifts').select('id,sender_name,grove_id,created_at').eq('id', gift_id).maybeSingle();
    if (giftError || !gift) throw new Error('Gift not found.');
    // The gift must be newly created; arbitrary stale IDs cannot be replayed as reminders.
    if (Date.now() - new Date(gift.created_at).getTime() > 3 * 60 * 1000) {
      return new Response(JSON.stringify({ ok: true, skipped: true }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    const { data: claim, error: claimError } = await admin
      .from('push_delivery_events').insert({ gift_id }).select('gift_id').maybeSingle();
    if (claimError) {
      if (claimError.code === '23505') return new Response(JSON.stringify({ ok: true, duplicate: true }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      throw claimError;
    }
    const { data: grove, error: groveError } = await admin
      .from('groves').select('owner_id,title').eq('id', gift.grove_id).maybeSingle();
    if (groveError || !grove) throw new Error('Grove not found.');
    const { data: subscriptions, error: subError } = await admin
      .from('push_subscriptions').select('subscription').eq('user_id', grove.owner_id);
    if (subError) throw subError;

    webpush.setVapidDetails(subject, publicKey, privateKey);
    const payload = JSON.stringify({
      title: 'A little surprise is waiting ✨',
      body: `${gift.sender_name} tucked a gift into ${grove.title}.`,
      url: './?open=giftbox',
      tag: `evergrove-gift-${gift.id}`,
    });
    const results = await Promise.allSettled((subscriptions ?? []).map(({ subscription }) =>
      webpush.sendNotification(subscription, payload)
    ));
    const stale = results.map((r, i) => ({ r, i })).filter(({ r }) =>
      r.status === 'rejected' && [404, 410].includes(Number((r.reason as { statusCode?: number })?.statusCode))
    );
    if (stale.length) {
      await admin.from('push_subscriptions').delete().in('endpoint', stale.map(({ i }) => subscriptions![i].subscription.endpoint));
    }
    return new Response(JSON.stringify({ ok: true, delivered: results.filter(r => r.status === 'fulfilled').length }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Push delivery failed.' }), {
      status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
