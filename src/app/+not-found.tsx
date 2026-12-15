import { Redirect } from 'expo-router';

/** An address that does not exist leads to the first screen of whoever has the app now, also when it is locked to forms. */
export default function NotFound() {
  return <Redirect href="/" />;
}
