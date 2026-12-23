import { CONFIG, isCloudConfigured } from './config.js';
let clientPromise;
export async function getSupabase(){
  if(!isCloudConfigured)return null;
  if(!clientPromise){
    clientPromise=import('https://esm.sh/@supabase/supabase-js@2').then(({createClient})=>createClient(CONFIG.SUPABASE_URL,CONFIG.SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}}));
  }
  return clientPromise;
}
export async function currentUser(){const sb=await getSupabase();if(!sb)return null;const {data:{user}}=await sb.auth.getUser();return user||null;}
export async function signIn(email){const sb=await getSupabase();if(!sb)throw new Error('Cloud sync is not configured yet.');return sb.auth.signInWithOtp({email,options:{emailRedirectTo:location.origin+location.pathname}});}
export async function cloudCreateGrove({name,title,revealDate,theme,avatarData}){
  const sb=await getSupabase();if(!sb)return null;
  const {data:{user}}=await sb.auth.getUser();if(!user)throw new Error('Sign in first to create a synced grove.');
  let avatarPath=null;
  if(avatarData){const blob=await (await fetch(avatarData)).blob();avatarPath=`${user.id}/avatar-${Date.now()}.webp`;const {error}=await sb.storage.from('grove-avatars').upload(avatarPath,blob,{contentType:'image/webp',upsert:true});if(error)throw error;}
  const {data:profile,error:profileError}=await sb.from('profiles').upsert({id:user.id,display_name:name,avatar_path:avatarPath},{onConflict:'id'}).select().single();if(profileError)throw profileError;
  const {data,error}=await sb.rpc('create_grove',{p_title:title,p_reveal_at:new Date(`${revealDate}T00:00:00`).toISOString(),p_theme:theme});if(error)throw error;
  let avatarUrl=null; if(avatarPath){const {data:signed}=await sb.storage.from('grove-avatars').createSignedUrl(avatarPath,3600);avatarUrl=signed?.signedUrl||null;}
  return {...data,ownerName:name,avatarUrl,avatarPath,profile};
}
export async function cloudPublicGrove(code){const sb=await getSupabase();if(!sb)return null;const {data,error}=await sb.rpc('get_public_grove',{p_invite_code:code.toUpperCase()});if(error)throw error;const row=data?.[0];if(!row)return null;const d=new Date(row.reveal_at);const revealDate=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;return {...row,revealDate};}
export async function cloudAddGift({code,senderName,message,emoji}){const sb=await getSupabase();if(!sb)return null;const {data,error}=await sb.rpc('add_guest_gift',{p_invite_code:code.toUpperCase(),p_sender_name:senderName||'A friend',p_message:message,p_emoji:emoji});if(error)throw error;try{await sb.functions.invoke('notify-new-gift',{body:{gift_id:data}});}catch(e){console.info('Notification delivery skipped',e);}return data;}
export async function cloudGetGifts(groveId){const sb=await getSupabase();if(!sb)return [];const {data,error}=await sb.from('gifts').select('id,sender_name,message,emoji,created_at').eq('grove_id',groveId).order('created_at',{ascending:false});if(error)throw error;return data||[];}
export async function cloudGetGallery(groveId){const sb=await getSupabase();if(!sb)return [];const {data,error}=await sb.from('gallery_items').select('id,object_path,caption,created_at').eq('grove_id',groveId).order('created_at',{ascending:false});if(error)throw error;return Promise.all((data||[]).map(async item=>{const {data:signed}=await sb.storage.from('grove-gallery').createSignedUrl(item.object_path,3600);return {...item,url:signed?.signedUrl||''};}));}
export async function cloudAddMemory({groveId,file,caption}){const sb=await getSupabase();if(!sb)return null;const {data:{user}}=await sb.auth.getUser();const path=`${user.id}/${groveId}/${crypto.randomUUID()}.webp`;const {error:uploadError}=await sb.storage.from('grove-gallery').upload(path,file,{contentType:'image/webp'});if(uploadError)throw uploadError;const {data,error}=await sb.from('gallery_items').insert({grove_id:groveId,object_path:path,caption}).select().single();if(error)throw error;return data;}
export async function cloudUpdateProfile({name,avatarData}){const sb=await getSupabase();if(!sb)return null;const {data:{user}}=await sb.auth.getUser();if(!user)throw new Error('Sign in first.');let avatarPath=null;if(avatarData){const blob=await (await fetch(avatarData)).blob();avatarPath=`${user.id}/avatar-${Date.now()}.webp`;const {error}=await sb.storage.from('grove-avatars').upload(avatarPath,blob,{contentType:'image/webp',upsert:true});if(error)throw error;}const values={id:user.id,display_name:name};if(avatarPath)values.avatar_path=avatarPath;const {error}=await sb.from('profiles').upsert(values,{onConflict:'id'});if(error)throw error;return true;}
export async function cloudUpdateGrove({groveId,title,revealDate}){const sb=await getSupabase();if(!sb)return null;const {error}=await sb.from('groves').update({title,reveal_at:new Date(`${revealDate}T00:00:00`).toISOString()}).eq('id',groveId);if(error)throw error;return true;}
export async function cloudSavePushSubscription(subscription){const sb=await getSupabase();if(!sb)return null;const {data:{user}}=await sb.auth.getUser();if(!user)throw new Error('Sign in to save notification settings.');const {error}=await sb.from('push_subscriptions').upsert({user_id:user.id,endpoint:subscription.endpoint,subscription:subscription.toJSON()},{onConflict:'endpoint'});if(error)throw error;return true;}

export async function cloudLoadMyGrove(){
  const sb=await getSupabase();if(!sb)return null;
  const {data,error}=await sb.rpc('get_my_grove');if(error)throw error;if(!data)return null;
  let avatarUrl=null;if(data.avatar_path){const {data:signed}=await sb.storage.from('grove-avatars').createSignedUrl(data.avatar_path,3600);avatarUrl=signed?.signedUrl||null;}
  const parsed=new Date(data.reveal_at);const revealDate=`${parsed.getFullYear()}-${String(parsed.getMonth()+1).padStart(2,'0')}-${String(parsed.getDate()).padStart(2,'0')}`;
  return {id:data.id,title:data.title,inviteCode:data.invite_code,revealDate,theme:data.theme,ownerName:data.owner_name||'Your name',avatarUrl,avatarPath:data.avatar_path,cloud:true};
}
export async function cloudGetGiftCount(groveId){const sb=await getSupabase();if(!sb)return 0;const {data,error}=await sb.rpc('get_gift_count',{p_grove_id:groveId});if(error)throw error;return Number(data||0);}
export async function cloudOnAuthStateChange(callback){const sb=await getSupabase();if(!sb)return null;return sb.auth.onAuthStateChange(callback);}
