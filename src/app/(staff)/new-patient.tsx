import { router } from 'expo-router';

import { Screen } from '@/components/Screen';
import { PatientEditor } from '@/components/staff/PatientEditor';

export default function NewPatient() {
  return (
    <Screen underHeader>
      <PatientEditor file={null} onSaved={(id) => router.replace({ pathname: '/patient/[id]', params: { id } })} />
    </Screen>
  );
}
