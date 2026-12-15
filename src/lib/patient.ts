import { backend } from './backend';
import { must } from './data';

export type PatientFile = {
  id: string;
  user_id: string | null;
  title: string | null;
  first_names: string | null;
  surname: string;
  id_number: string | null;
  date_of_birth: string | null;
  sex: 'female' | 'male' | 'other' | null;
  email: string | null;
  mobile: string | null;
  address: string | null;
  medical_aid_scheme: string | null;
  medical_aid_number: string | null;
  medical_aid_plan: string | null;
  dependant_code: string | null;
  main_member: string | null;
  next_of_kin_name: string | null;
  next_of_kin_relationship: string | null;
  next_of_kin_phone: string | null;
  referring_doctor: string | null;
  goodx_reference: string | null;
};

export type LinkRequest = { id: string; status: 'pending' | 'linked' | 'rejected'; created_at: string; note: string | null };

export const fullName = (p: Pick<PatientFile, 'title' | 'first_names' | 'surname'>) =>
  [p.title, p.first_names, p.surname].filter(Boolean).join(' ');

/**
 * The signed-in person's own patient file, if the practice has linked one,
 * and their latest request to be linked.
 */
export async function loadMyFile(userId: string): Promise<{ file: PatientFile | null; request: LinkRequest | null }> {
  const [files, requests] = await Promise.all([
    must(backend.from('patients').select('*').eq('user_id', userId).limit(1)),
    must(
      backend
        .from('account_link_requests')
        .select('id, status, created_at, note')
        .order('created_at', { ascending: false })
        .limit(1),
    ),
  ]);
  return {
    file: ((files as PatientFile[])[0] ?? null),
    request: ((requests as LinkRequest[])[0] ?? null),
  };
}

/**
 * A typed name as a search pattern: letters, digits, spaces, hyphens, and apostrophes. Those are typed straight or
 * curly, so either finds the other ("_" stands for any one character).
 */
export const namePattern = (name: string) => name.replace(/[^\p{L}\p{M}\d '’-]/gu, '').replace(/['’]/g, '_');
