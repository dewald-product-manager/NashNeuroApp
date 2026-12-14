import { router } from 'expo-router';

import { Screen } from '@/components/Screen';
import { Empty, Heading, Loaded, Row } from '@/components/ui';
import { must, useLoad } from '@/lib/data';
import { formatDate } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { latestTemplates } from '@/forms/engine';
import type { FormTemplate } from '@/forms/types';

type Assignment = { id: string; template_slug: string; due_at: string | null; note: string | null };
type Sent = { id: string; reference: string; created_at: string; status: string; score: number | null; form_templates: { title: string } | null };

async function loadForms() {
  const [templates, assignments, sent] = await Promise.all([
    must(supabase.from('form_templates').select('id, slug, version, kind, title, description, available_to_patients').eq('active', true)),
    must(supabase.from('form_assignments').select('id, template_slug, due_at, note').eq('status', 'open').order('created_at')),
    must(
      supabase
        .from('form_submissions')
        .select('id, reference, created_at, status, score, form_templates(title)')
        .order('created_at', { ascending: false })
        .limit(30),
    ),
  ]);
  const latest = latestTemplates(templates as FormTemplate[]);
  return {
    available: latest.filter((t) => t.available_to_patients),
    titles: Object.fromEntries(latest.map((t) => [t.slug, t.title])),
    assignments: assignments as Assignment[],
    sent: sent as unknown as Sent[],
  };
}

export default function Forms() {
  const { data, loading, error, reload } = useLoad(loadForms);
  return (
    <Screen title="Forms" onRefresh={reload}>
      <Loaded loading={loading} error={error}>
        {data && data.assignments.length > 0 ? (
          <>
            <Heading>The practice asked you to fill in</Heading>
            {data.assignments.map((a) => (
              <Row
                key={a.id}
                icon="alert-circle-outline"
                title={data.titles[a.template_slug] ?? 'Form'}
                subtitle={[a.note, a.due_at ? `Please send by ${formatDate(a.due_at)}` : null].filter(Boolean).join(' · ') || undefined}
                onPress={() => router.push({ pathname: '/form/[slug]', params: { slug: a.template_slug } })}
              />
            ))}
          </>
        ) : null}

        <Heading>Forms you can fill in</Heading>
        {data?.available.map((t) => (
          <Row
            key={t.id}
            icon="document-text-outline"
            title={t.title}
            subtitle={t.description ?? undefined}
            onPress={() => router.push({ pathname: '/form/[slug]', params: { slug: t.slug } })}
          />
        ))}

        <Heading>Sent</Heading>
        {data?.sent.length === 0 ? <Empty>Forms you send appear here, with their reference.</Empty> : null}
        {data?.sent.map((s) => (
          <Row
            key={s.id}
            title={s.form_templates?.title ?? 'Form'}
            subtitle={`${formatDate(s.created_at)} · ${s.reference}${s.score !== null ? ` · score ${s.score}` : ''}`}
            badge={s.status === 'submitted' ? { text: 'Sent' } : { text: 'Received', tone: 'good' }}
          />
        ))}
      </Loaded>
    </Screen>
  );
}
