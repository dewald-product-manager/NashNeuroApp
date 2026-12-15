import { router } from 'expo-router';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { ActionGrid, Empty, Heading, Loaded, Row } from '@/components/ui';
import { must, useLoad } from '@/lib/data';
import { addDays, formatTime, todayIso } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';

type Today = { id: string; starts_at: string; status: string; patients: { first_names: string | null; surname: string } | null; appointment_types: { name: string } | null };

// A count that failed must not look like "nothing waiting".
const count = (query: PromiseLike<{ count: number | null; error: { message: string; code?: string } | null }>) =>
  must(query.then((r) => ({ data: r.count ?? 0, error: r.error }))) as Promise<number>;

async function loadDashboard() {
  const today = todayIso();
  const start = new Date(`${today}T00:00:00+02:00`).toISOString();
  const end = new Date(`${addDays(today, 1)}T00:00:00+02:00`).toISOString();
  const [forms, uploads, links, requests, unread, noteDrafts, scriptDrafts, dataRequests, feedback, todayList] = await Promise.all([
    count(supabase.from('form_submissions').select('id', { count: 'exact', head: true }).eq('status', 'submitted')),
    count(supabase.from('documents').select('id', { count: 'exact', head: true }).eq('status', 'quarantine')),
    count(supabase.from('account_link_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending')),
    count(supabase.from('appointments').select('id', { count: 'exact', head: true }).eq('status', 'requested')),
    count(supabase.from('messages').select('id', { count: 'exact', head: true }).eq('from_practice', false).is('read_by_staff_at', null)),
    count(supabase.from('sick_notes').select('id', { count: 'exact', head: true }).eq('status', 'draft')),
    count(supabase.from('prescriptions').select('id', { count: 'exact', head: true }).eq('status', 'draft')),
    count(supabase.from('data_requests').select('id', { count: 'exact', head: true }).in('status', ['open', 'in_progress'])),
    count(supabase.from('doctor_referrals').select('id', { count: 'exact', head: true }).eq('feedback_status', 'waiting')),
    must(
      supabase
        .from('appointments')
        .select('id, starts_at, status, patients(first_names, surname), appointment_types(name)')
        .gte('starts_at', start)
        .lt('starts_at', end)
        .in('status', ['confirmed', 'completed', 'no_show'])
        .order('starts_at'),
    ),
  ]);
  return { forms, uploads, links, requests, unread, drafts: noteDrafts + scriptDrafts, dataRequests, feedback, today: todayList as unknown as Today[] };
}

export default function Dashboard() {
  const { profile, isAdmin, signOut } = useAuth();
  const { data, loading, error, reload } = useLoad(loadDashboard);
  return (
    <Screen title={`Good day${profile?.full_name ? `, ${profile.full_name.split(' ')[0]}` : ''}`} onRefresh={reload}>
      <Loaded loading={loading} error={error}>
        <ActionGrid
          actions={[
            { label: 'New forms', icon: 'file-tray-full-outline', onPress: () => router.push('/submissions'), count: data?.forms },
            { label: 'Uploads to check', icon: 'shield-checkmark-outline', onPress: () => router.push('/uploads'), count: data?.uploads },
            { label: 'Accounts to link', icon: 'link-outline', onPress: () => router.push('/link-requests'), count: data?.links },
            { label: 'Booking requests', icon: 'calendar-outline', onPress: () => router.push('/schedule'), count: data?.requests },
            { label: 'Unread messages', icon: 'chatbubbles-outline', onPress: () => router.push('/inbox'), count: data?.unread },
            { label: 'To sign', icon: 'medkit-outline', onPress: () => router.push('/to-sign'), count: data?.drafts },
            { label: 'Doctors to update', icon: 'people-outline', onPress: () => router.push('/referring-doctors'), count: data?.feedback },
          ]}
        />
        {data?.dataRequests ? (
          <Row icon="document-lock-outline" title={`${data.dataRequests} privacy request(s) waiting`} subtitle="POPIA requests must be answered within 30 days." onPress={() => router.push('/data-requests')} />
        ) : null}
        <Heading>Today</Heading>
        {data?.today.length === 0 ? <Empty>No confirmed appointments today.</Empty> : null}
        {data?.today.map((a) => (
          <Row
            key={a.id}
            title={`${formatTime(a.starts_at)}  ${[a.patients?.first_names, a.patients?.surname].filter(Boolean).join(' ')}`}
            subtitle={a.appointment_types?.name}
            badge={a.status === 'completed' ? { text: 'Seen', tone: 'good' } : a.status === 'no_show' ? { text: 'Missed', tone: 'bad' } : undefined}
            onPress={() => router.push('/schedule')}
          />
        ))}
      </Loaded>
      <Row icon="settings-outline" title="Practice settings" subtitle={isAdmin ? 'Hours, doctors, signing, security' : 'Consulting hours and closed days'} onPress={() => router.push('/settings')} />
      <Button label="Sign out" variant="secondary" onPress={signOut} />
    </Screen>
  );
}
