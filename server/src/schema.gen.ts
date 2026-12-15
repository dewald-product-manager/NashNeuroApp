// Made by server/scripts/schema.ts from db/migrations. Do not edit: run `npm run db:schema`.

/** Tables a signed-in person has any right to, with the type of each column. Which rows: the database decides. */
export const TABLES: Record<string, Record<string, string>> = {
  "account_link_requests": {
    "id": "uuid",
    "user_id": "uuid",
    "first_names": "text",
    "surname": "text",
    "id_number": "text",
    "date_of_birth": "date",
    "mobile": "text",
    "status": "text",
    "patient_id": "uuid",
    "handled_by": "uuid",
    "handled_at": "timestamp with time zone",
    "note": "text",
    "created_at": "timestamp with time zone"
  },
  "app_settings": {
    "id": "boolean",
    "require_staff_mfa": "boolean",
    "min_app_version": "text",
    "download_url": "text",
    "updated_at": "timestamp with time zone",
    "sick_note_signing": "text",
    "aes_provider": "text"
  },
  "appointment_types": {
    "id": "uuid",
    "name": "text",
    "description": "text",
    "duration_minutes": "smallint",
    "mode": "text",
    "bookable_online": "boolean",
    "active": "boolean",
    "position": "smallint",
    "created_at": "timestamp with time zone"
  },
  "appointments": {
    "id": "uuid",
    "reference": "text",
    "patient_id": "uuid",
    "appointment_type_id": "uuid",
    "starts_at": "timestamp with time zone",
    "ends_at": "timestamp with time zone",
    "status": "text",
    "patient_note": "text",
    "practice_message": "text",
    "requested_by": "uuid",
    "confirmed_by": "uuid",
    "confirmed_at": "timestamp with time zone",
    "cancelled_by": "uuid",
    "cancelled_at": "timestamp with time zone",
    "created_at": "timestamp with time zone",
    "updated_at": "timestamp with time zone"
  },
  "audit_log": {
    "id": "bigint",
    "at": "timestamp with time zone",
    "actor": "uuid",
    "action": "text",
    "table_name": "text",
    "row_id": "text",
    "patient_id": "uuid",
    "changed_columns": "text[]"
  },
  "availability": {
    "id": "uuid",
    "weekday": "smallint",
    "start_time": "time without time zone",
    "end_time": "time without time zone",
    "active": "boolean",
    "created_at": "timestamp with time zone"
  },
  "availability_blocks": {
    "id": "uuid",
    "starts_at": "timestamp with time zone",
    "ends_at": "timestamp with time zone",
    "reason": "text",
    "created_by": "uuid",
    "created_at": "timestamp with time zone"
  },
  "consents": {
    "id": "uuid",
    "user_id": "uuid",
    "kind": "text",
    "version": "text",
    "granted": "boolean",
    "created_at": "timestamp with time zone"
  },
  "data_requests": {
    "id": "uuid",
    "user_id": "uuid",
    "patient_id": "uuid",
    "kind": "text",
    "details": "text",
    "status": "text",
    "due_at": "timestamp with time zone",
    "response": "text",
    "handled_by": "uuid",
    "resolved_at": "timestamp with time zone",
    "created_at": "timestamp with time zone"
  },
  "doctor_referrals": {
    "id": "uuid",
    "reference": "text",
    "referring_doctor_id": "uuid",
    "patient_id": "uuid",
    "patient_name": "text",
    "urgency": "text",
    "received_at": "timestamp with time zone",
    "feedback_status": "text",
    "feedback_at": "timestamp with time zone",
    "feedback_by": "uuid",
    "created_at": "timestamp with time zone",
    "updated_at": "timestamp with time zone"
  },
  "documents": {
    "id": "uuid",
    "patient_id": "uuid",
    "submission_id": "uuid",
    "direction": "text",
    "category": "text",
    "title": "text",
    "storage_path": "text",
    "mime_type": "text",
    "size_bytes": "bigint",
    "status": "text",
    "clinician_hold": "boolean",
    "uploaded_by": "uuid",
    "released_by": "uuid",
    "released_at": "timestamp with time zone",
    "voided_at": "timestamp with time zone",
    "void_reason": "text",
    "created_at": "timestamp with time zone"
  },
  "form_assignments": {
    "id": "uuid",
    "patient_id": "uuid",
    "template_slug": "text",
    "due_at": "timestamp with time zone",
    "note": "text",
    "status": "text",
    "submission_id": "uuid",
    "assigned_by": "uuid",
    "created_at": "timestamp with time zone"
  },
  "form_submissions": {
    "id": "uuid",
    "reference": "text",
    "template_id": "uuid",
    "patient_id": "uuid",
    "submitted_by": "uuid",
    "answers": "jsonb",
    "signed_name": "text",
    "signed_at": "timestamp with time zone",
    "signature_method": "text",
    "content_sha256": "text",
    "score": "numeric",
    "status": "text",
    "reviewed_by": "uuid",
    "reviewed_at": "timestamp with time zone",
    "filed_at": "timestamp with time zone",
    "created_at": "timestamp with time zone",
    "device_id": "uuid",
    "device_attempt": "uuid",
    "given_first_names": "text",
    "given_surname": "text",
    "given_birth_date": "date"
  },
  "form_templates": {
    "id": "uuid",
    "slug": "text",
    "version": "integer",
    "kind": "text",
    "title": "text",
    "description": "text",
    "schema": "jsonb",
    "scoring": "jsonb",
    "available_to_patients": "boolean",
    "active": "boolean",
    "created_by": "uuid",
    "created_at": "timestamp with time zone"
  },
  "forms_devices": {
    "id": "uuid",
    "name": "text",
    "form_slugs": "text[]",
    "locked_by": "uuid",
    "created_at": "timestamp with time zone",
    "seen_at": "timestamp with time zone",
    "ended_at": "timestamp with time zone"
  },
  "message_threads": {
    "id": "uuid",
    "patient_id": "uuid",
    "subject": "text",
    "category": "text",
    "status": "text",
    "created_by": "uuid",
    "created_at": "timestamp with time zone",
    "last_message_at": "timestamp with time zone"
  },
  "messages": {
    "id": "uuid",
    "thread_id": "uuid",
    "patient_id": "uuid",
    "sender_id": "uuid",
    "from_practice": "boolean",
    "body": "text",
    "read_by_patient_at": "timestamp with time zone",
    "read_by_staff_at": "timestamp with time zone",
    "created_at": "timestamp with time zone"
  },
  "patient_proxies": {
    "id": "uuid",
    "patient_id": "uuid",
    "proxy_user_id": "uuid",
    "relationship": "text",
    "authorised_by_patient": "boolean",
    "verified_by": "uuid",
    "starts_at": "timestamp with time zone",
    "ends_at": "timestamp with time zone",
    "created_at": "timestamp with time zone"
  },
  "patients": {
    "id": "uuid",
    "user_id": "uuid",
    "title": "text",
    "first_names": "text",
    "surname": "text",
    "id_number": "text",
    "date_of_birth": "date",
    "sex": "text",
    "email": "text",
    "mobile": "text",
    "address": "text",
    "medical_aid_scheme": "text",
    "medical_aid_number": "text",
    "medical_aid_plan": "text",
    "dependant_code": "text",
    "main_member": "text",
    "next_of_kin_name": "text",
    "next_of_kin_relationship": "text",
    "next_of_kin_phone": "text",
    "referring_doctor": "text",
    "goodx_reference": "text",
    "created_by": "uuid",
    "created_at": "timestamp with time zone",
    "updated_at": "timestamp with time zone"
  },
  "payment_events": {
    "id": "bigint",
    "received_at": "timestamp with time zone",
    "provider": "text",
    "event": "text",
    "provider_reference": "text",
    "payment_request_id": "uuid",
    "amount_cents": "integer",
    "currency": "text",
    "outcome": "text"
  },
  "payment_requests": {
    "id": "uuid",
    "reference": "text",
    "patient_id": "uuid",
    "appointment_id": "uuid",
    "description": "text",
    "amount_cents": "integer",
    "currency": "text",
    "status": "text",
    "provider": "text",
    "provider_reference": "text",
    "checkout_url": "text",
    "paid_at": "timestamp with time zone",
    "due_at": "timestamp with time zone",
    "created_by": "uuid",
    "created_at": "timestamp with time zone",
    "updated_at": "timestamp with time zone"
  },
  "practice": {
    "id": "boolean",
    "name": "text",
    "practice_number": "text",
    "address": "text",
    "phone": "text",
    "email": "text",
    "timezone": "text",
    "updated_at": "timestamp with time zone"
  },
  "practitioners": {
    "id": "uuid",
    "profile_id": "uuid",
    "full_name": "text",
    "initials": "text",
    "surname": "text",
    "qualifications": "text",
    "hpcsa_number": "text",
    "practice_number": "text",
    "active": "boolean",
    "created_at": "timestamp with time zone",
    "updated_at": "timestamp with time zone"
  },
  "prescription_items": {
    "id": "uuid",
    "prescription_id": "uuid",
    "position": "smallint",
    "medicine": "text",
    "strength": "text",
    "dosage_form": "text",
    "quantity": "text",
    "quantity_words": "text",
    "directions": "text",
    "schedule": "smallint",
    "repeats": "smallint"
  },
  "prescriptions": {
    "id": "uuid",
    "serial": "text",
    "patient_id": "uuid",
    "practitioner_id": "uuid",
    "diagnosis_disclosed": "boolean",
    "diagnosis": "text",
    "notes": "text",
    "status": "text",
    "issued_at": "timestamp with time zone",
    "snapshot": "jsonb",
    "content_sha256": "text",
    "signed_by": "uuid",
    "signature_level": "text",
    "void_reason": "text",
    "voided_at": "timestamp with time zone",
    "created_by": "uuid",
    "created_at": "timestamp with time zone",
    "updated_at": "timestamp with time zone",
    "signed_document_id": "uuid",
    "signed_file_sha256": "text",
    "signature_provider": "text"
  },
  "profiles": {
    "id": "uuid",
    "role": "public.app_role",
    "full_name": "text",
    "created_at": "timestamp with time zone",
    "updated_at": "timestamp with time zone"
  },
  "referring_doctors": {
    "id": "uuid",
    "full_name": "text",
    "email": "text",
    "phone": "text",
    "practice_number": "text",
    "hpcsa_number": "text",
    "notes": "text",
    "source": "text",
    "active": "boolean",
    "created_at": "timestamp with time zone",
    "updated_at": "timestamp with time zone"
  },
  "reminders": {
    "id": "uuid",
    "patient_id": "uuid",
    "kind": "text",
    "title": "text",
    "body": "text",
    "due_at": "timestamp with time zone",
    "link": "text",
    "related_id": "uuid",
    "dismissed_at": "timestamp with time zone",
    "created_by": "uuid",
    "created_at": "timestamp with time zone"
  },
  "sick_notes": {
    "id": "uuid",
    "serial": "text",
    "patient_id": "uuid",
    "practitioner_id": "uuid",
    "employer_number": "text",
    "examined_at": "timestamp with time zone",
    "basis": "text",
    "diagnosis_disclosed": "boolean",
    "diagnosis_lay": "text",
    "fitness": "text",
    "from_date": "date",
    "to_date": "date",
    "status": "text",
    "issued_at": "timestamp with time zone",
    "snapshot": "jsonb",
    "content_sha256": "text",
    "signed_by": "uuid",
    "signature_level": "text",
    "void_reason": "text",
    "voided_at": "timestamp with time zone",
    "created_by": "uuid",
    "created_at": "timestamp with time zone",
    "updated_at": "timestamp with time zone",
    "signed_document_id": "uuid",
    "signed_file_sha256": "text",
    "signature_provider": "text"
  },
  "signing_events": {
    "id": "bigint",
    "at": "timestamp with time zone",
    "action": "text",
    "kind": "text",
    "document_id": "uuid",
    "serial": "text",
    "patient_id": "uuid",
    "signature_level": "text",
    "provider": "text",
    "content_sha256": "text",
    "file_sha256": "text",
    "signer": "uuid",
    "signer_name": "text",
    "hpcsa_number": "text",
    "second_step_at": "timestamp with time zone",
    "session_id": "text",
    "ip": "text",
    "user_agent": "text"
  }
};

/** Columns that point to a row of another table. */
export const LINKS: { from: string; column: string; to: string; toColumn: string }[] = [
  {
    "from": "account_link_requests",
    "column": "handled_by",
    "to": "profiles",
    "toColumn": "id"
  },
  {
    "from": "account_link_requests",
    "column": "patient_id",
    "to": "patients",
    "toColumn": "id"
  },
  {
    "from": "appointments",
    "column": "appointment_type_id",
    "to": "appointment_types",
    "toColumn": "id"
  },
  {
    "from": "appointments",
    "column": "confirmed_by",
    "to": "profiles",
    "toColumn": "id"
  },
  {
    "from": "appointments",
    "column": "patient_id",
    "to": "patients",
    "toColumn": "id"
  },
  {
    "from": "data_requests",
    "column": "handled_by",
    "to": "profiles",
    "toColumn": "id"
  },
  {
    "from": "data_requests",
    "column": "patient_id",
    "to": "patients",
    "toColumn": "id"
  },
  {
    "from": "doctor_referrals",
    "column": "feedback_by",
    "to": "profiles",
    "toColumn": "id"
  },
  {
    "from": "doctor_referrals",
    "column": "patient_id",
    "to": "patients",
    "toColumn": "id"
  },
  {
    "from": "doctor_referrals",
    "column": "referring_doctor_id",
    "to": "referring_doctors",
    "toColumn": "id"
  },
  {
    "from": "documents",
    "column": "patient_id",
    "to": "patients",
    "toColumn": "id"
  },
  {
    "from": "documents",
    "column": "released_by",
    "to": "profiles",
    "toColumn": "id"
  },
  {
    "from": "documents",
    "column": "submission_id",
    "to": "form_submissions",
    "toColumn": "id"
  },
  {
    "from": "form_assignments",
    "column": "patient_id",
    "to": "patients",
    "toColumn": "id"
  },
  {
    "from": "form_submissions",
    "column": "device_id",
    "to": "forms_devices",
    "toColumn": "id"
  },
  {
    "from": "form_submissions",
    "column": "patient_id",
    "to": "patients",
    "toColumn": "id"
  },
  {
    "from": "form_submissions",
    "column": "reviewed_by",
    "to": "profiles",
    "toColumn": "id"
  },
  {
    "from": "form_submissions",
    "column": "template_id",
    "to": "form_templates",
    "toColumn": "id"
  },
  {
    "from": "forms_devices",
    "column": "locked_by",
    "to": "profiles",
    "toColumn": "id"
  },
  {
    "from": "message_threads",
    "column": "patient_id",
    "to": "patients",
    "toColumn": "id"
  },
  {
    "from": "messages",
    "column": "thread_id",
    "to": "message_threads",
    "toColumn": "id"
  },
  {
    "from": "patient_proxies",
    "column": "patient_id",
    "to": "patients",
    "toColumn": "id"
  },
  {
    "from": "patient_proxies",
    "column": "verified_by",
    "to": "profiles",
    "toColumn": "id"
  },
  {
    "from": "payment_events",
    "column": "payment_request_id",
    "to": "payment_requests",
    "toColumn": "id"
  },
  {
    "from": "payment_requests",
    "column": "appointment_id",
    "to": "appointments",
    "toColumn": "id"
  },
  {
    "from": "payment_requests",
    "column": "patient_id",
    "to": "patients",
    "toColumn": "id"
  },
  {
    "from": "practitioners",
    "column": "profile_id",
    "to": "profiles",
    "toColumn": "id"
  },
  {
    "from": "prescription_items",
    "column": "prescription_id",
    "to": "prescriptions",
    "toColumn": "id"
  },
  {
    "from": "prescriptions",
    "column": "patient_id",
    "to": "patients",
    "toColumn": "id"
  },
  {
    "from": "prescriptions",
    "column": "practitioner_id",
    "to": "practitioners",
    "toColumn": "id"
  },
  {
    "from": "prescriptions",
    "column": "signed_by",
    "to": "profiles",
    "toColumn": "id"
  },
  {
    "from": "prescriptions",
    "column": "signed_document_id",
    "to": "documents",
    "toColumn": "id"
  },
  {
    "from": "reminders",
    "column": "patient_id",
    "to": "patients",
    "toColumn": "id"
  },
  {
    "from": "sick_notes",
    "column": "patient_id",
    "to": "patients",
    "toColumn": "id"
  },
  {
    "from": "sick_notes",
    "column": "practitioner_id",
    "to": "practitioners",
    "toColumn": "id"
  },
  {
    "from": "sick_notes",
    "column": "signed_by",
    "to": "profiles",
    "toColumn": "id"
  },
  {
    "from": "sick_notes",
    "column": "signed_document_id",
    "to": "documents",
    "toColumn": "id"
  },
  {
    "from": "signing_events",
    "column": "patient_id",
    "to": "patients",
    "toColumn": "id"
  }
];

/** Functions a signed-in person may call. */
export const FUNCTIONS: Record<string, { args: Record<string, string>; returns: 'rows' | 'value' | 'nothing' }> = {
  "attach_signed_pdf": {
    "args": {
      "p_kind": "text",
      "p_id": "uuid",
      "p_document": "uuid",
      "p_sha256": "text"
    },
    "returns": "nothing"
  },
  "available_slots": {
    "args": {
      "p_type": "uuid",
      "p_from": "date",
      "p_days": "integer"
    },
    "returns": "rows"
  },
  "cancel_my_appointment": {
    "args": {
      "p_id": "uuid"
    },
    "returns": "nothing"
  },
  "discard_draft": {
    "args": {
      "p_kind": "text",
      "p_id": "uuid"
    },
    "returns": "nothing"
  },
  "dismiss_reminder": {
    "args": {
      "p_id": "uuid"
    },
    "returns": "nothing"
  },
  "issue_prescription": {
    "args": {
      "p_id": "uuid",
      "p_version": "timestamp with time zone"
    },
    "returns": "value"
  },
  "link_account": {
    "args": {
      "p_request": "uuid",
      "p_patient": "uuid"
    },
    "returns": "value"
  },
  "log_patient_view": {
    "args": {
      "p_patient": "uuid",
      "p_what": "text"
    },
    "returns": "nothing"
  },
  "make_file_for_form": {
    "args": {
      "p_form": "uuid",
      "p_details": "jsonb"
    },
    "returns": "value"
  },
  "mark_thread_read": {
    "args": {
      "p_thread": "uuid"
    },
    "returns": "nothing"
  },
  "request_appointment": {
    "args": {
      "p_type": "uuid",
      "p_starts_at": "timestamp with time zone",
      "p_note": "text",
      "p_patient": "uuid"
    },
    "returns": "value"
  },
  "save_prescription_draft": {
    "args": {
      "p_id": "uuid",
      "p_draft": "jsonb",
      "p_items": "jsonb"
    },
    "returns": "value"
  },
  "sign_sick_note": {
    "args": {
      "p_id": "uuid",
      "p_version": "timestamp with time zone"
    },
    "returns": "value"
  },
  "start_thread": {
    "args": {
      "p_patient": "uuid",
      "p_subject": "text",
      "p_category": "text",
      "p_body": "text"
    },
    "returns": "value"
  },
  "unlink_account": {
    "args": {
      "p_patient": "uuid"
    },
    "returns": "rows"
  },
  "update_my_details": {
    "args": {
      "p_patient": "uuid",
      "p_details": "jsonb"
    },
    "returns": "nothing"
  },
  "verify_document": {
    "args": {
      "p_serial": "text"
    },
    "returns": "rows"
  },
  "void_clinical_document": {
    "args": {
      "p_kind": "text",
      "p_id": "uuid",
      "p_reason": "text"
    },
    "returns": "nothing"
  }
};
