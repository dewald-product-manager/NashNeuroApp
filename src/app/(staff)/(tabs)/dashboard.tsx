import { router } from 'expo-router';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { ActionGrid, Empty, Heading, Loaded, Row } from '@/components/ui';
import { countOf, must, useLoad } from '@/lib/data';
import { addDays, formatTime, todayIso } from '@/lib/format';
import { backend } from '@/lib/backend';
import { useAuth } from '@/providers/AuthProvider';

type Today = { id: string; starts_at: string; status: string; patients: { first_names: string | null; surname: string } | null; appointment_types: { name: string } | null };

async function loadDashboard() {
  const today = todayIso();
  const start = new Date(`${today}T00:00:00+02:00`).toISOString();
  const end = new Date(`${addDays(today, 1)}T00:00:00+02:00`).toISOString();
  const [forms, uploads, links, requests, unread, noteDrafts, scriptDrafts, dataRequests, feedback, todayList] = await Promise.all([
    countOf(backend.from('form_submissions').count().eq('status', 'submitted')),
    countOf(backend.from('documents').count().eq('status', 'quarantine')),
    countOf(backend.from('account_link_requests').count().eq('status', 'pending')),
    countOf(backend.from('appointments').count().eq('status', 'requested')),
    countOf(backend.from('messages').count().eq('from_practice', false).isNull('read_by_staff_at')),
    countOf(backend.from('sick_notes').count().eq('status', 'draft')),
    countOf(backend.from('prescriptions').count().eq('status', 'draft')),
    countOf(backend.from('data_requests').count().in('status', ['open', 'in_progress'])),
    countOf(backend.from('doctor_referrals').count().eq('feedback_status', 'waiting')),
    must(
      backend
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
      <Row icon="settings-outline" title="Practice settings" subtitle={isAdmin ? 'Forms mode, hours, doctors, signing, security' : 'Forms mode, consulting hours and closed days'} onPress={() => router.push('/settings')} />
      <Button label="Sign out" variant="secondary" onPress={signOut} />
    </Screen>
  );
}
