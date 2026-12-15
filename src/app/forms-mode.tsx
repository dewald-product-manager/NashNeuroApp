import { useCallback, useEffect, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { FillIn } from '@/components/formsMode/FillIn';
import { Unlock } from '@/components/formsMode/Unlock';
import { useIdle } from '@/components/formsMode/useIdle';
import { SharedDevice } from '@/components/inputs';
import { Screen } from '@/components/Screen';
import { Body, Card, Empty, Heading, Loaded, Row } from '@/components/ui';
import type { FormTemplate } from '@/forms/types';
import { backend } from '@/lib/backend';
import { must, useLoad } from '@/lib/data';
import { clearClipboard } from '@/lib/sharedDevice';
import { colors } from '@/theme';

type Step = { at: 'list' } | { at: 'form'; form: FormTemplate } | { at: 'sent'; reference: string } | { at: 'unlock' };

const loadForms = async () =>
  ((await must(backend.formsMode.forms())) as FormTemplate[]).sort((a, b) => a.title.localeCompare(b.title));

/**
 * The only screen of an iPad that is locked to forms (Settings, "Forms mode"). There is nothing to navigate to: each
 * step replaces the one before it, and with it everything that was typed. The server knows this iPad only as a
 * place where forms are filled in, so even a fault here could not show a patient file.
 */
export default function FormsModeScreen() {
  const [step, setStep] = useState<Step>({ at: 'list' });
  const { data, loading, error, reload } = useLoad(loadForms);

  const startOver = useCallback(() => {
    void clearClipboard();
    setStep({ at: 'list' });
    // The practice may have changed a form, or stopped this iPad, since the last patient.
    reload();
  }, [reload]);
  const { asking, touched, stay } = useIdle(step.at !== 'list', startOver);

  useEffect(() => {
    void clearClipboard();
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);

  // The thank-you page leaves by itself, so the next patient starts at the list.
  useEffect(() => {
    if (step.at !== 'sent') return;
    const timer = setTimeout(startOver, 30_000);
    return () => clearTimeout(timer);
  }, [step.at, startOver]);

  return (
    <SharedDevice.Provider value>
      <View
        style={styles.fill}
        onStartShouldSetResponderCapture={() => {
          touched();
          return false;
        }}
      >
        {step.at === 'list' ? (
          <Screen title="Welcome" onRefresh={reload}>
            <Body>Choose the form that reception asked you to fill in.</Body>
            <Loaded loading={loading} error={error}>
              {data?.length === 0 ? <Empty>There are no forms to fill in right now. Please ask reception.</Empty> : null}
              {data?.map((form) => (
                <Row
                  key={form.id}
                  icon="document-text-outline"
                  title={form.title}
                  subtitle={form.description ?? undefined}
                  onPress={() => setStep({ at: 'form', form })}
                />
              ))}
            </Loaded>
            {error ? <Button label="Try again" onPress={reload} /> : null}
            <View style={styles.staff}>
              <Button label="For staff" variant="secondary" onPress={() => setStep({ at: 'unlock' })} />
            </View>
          </Screen>
        ) : null}

        {step.at === 'form' ? (
          <FillIn form={step.form} onTyped={touched} onSent={(reference) => setStep({ at: 'sent', reference })} onStop={startOver} />
        ) : null}

        {step.at === 'sent' ? (
          <Screen title="Thank you">
            <Card tone="highlight">
              <Heading>Your form was sent to the practice</Heading>
              <Body>Please give the iPad back to reception.</Body>
              <Body muted>{`Reference ${step.reference}`}</Body>
            </Card>
            <Button label="Done" onPress={startOver} />
          </Screen>
        ) : null}

        {step.at === 'unlock' ? <Unlock onTyped={touched} onBack={startOver} /> : null}

        {asking ? (
          <View style={styles.cover} accessibilityViewIsModal>
            <Screen title="Are you still there?">
              <Body>Your answers are hidden. They are cleared in a minute if nobody answers.</Body>
              <Button label="Yes, carry on" onPress={stay} />
              <Button
                label="Clear everything"
                variant="secondary"
                onPress={() => {
                  stay();
                  startOver();
                }}
              />
            </Screen>
          </View>
        ) : null}
      </View>
    </SharedDevice.Provider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  staff: { marginTop: 'auto', alignItems: 'center' },
  cover: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.surface },
});
