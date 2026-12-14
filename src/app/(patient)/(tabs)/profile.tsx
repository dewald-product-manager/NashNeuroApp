import { router } from 'expo-router';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { Body, Card, Heading, Loaded, Row } from '@/components/ui';
import { useLoad } from '@/lib/data';
import { formatDateOnly } from '@/lib/format';
import { fullName, loadMyFile } from '@/lib/patient';
import { useAuth } from '@/providers/AuthProvider';

export default function Profile() {
  const { session, profile, signOut } = useAuth();
  const userId = session?.user.id ?? '';
  const { data, loading, error, reload } = useLoad(() => loadMyFile(userId), userId);
  const file = data?.file;

  return (
    <Screen title="Profile" onRefresh={reload}>
      <Loaded loading={loading} error={error}>
        <Card>
          <Heading>{file ? fullName(file) : (profile?.full_name ?? 'Your account')}</Heading>
          <Body muted>{session?.user.email}</Body>
          {file?.date_of_birth ? <Body muted>Born {formatDateOnly(file.date_of_birth)}</Body> : null}
          {!file ? <Body muted>Not yet linked to a patient file.</Body> : null}
        </Card>
        {file ? <Row icon="create-outline" title="My contact and medical aid details" onPress={() => router.push('/my-details')} /> : (
          <Row icon="link-outline" title="Link my account to my patient file" onPress={() => router.push('/link')} />
        )}
        <Row icon="calendar-outline" title="Appointments" onPress={() => router.push('/appointments')} />
        <Row icon="card-outline" title="Payments" onPress={() => router.push('/payments')} />
        <Row icon="shield-checkmark-outline" title="Privacy and my data" subtitle="Consents, a copy of your file, who opened it" onPress={() => router.push('/privacy')} />
        <Body muted>
          The app locks itself after a minute in the background and asks for your fingerprint, face or phone PIN.
          Screenshots are blocked to protect your information.
        </Body>
        <Button label="Sign out" variant="secondary" onPress={signOut} />
      </Loaded>
    </Screen>
  );
}
