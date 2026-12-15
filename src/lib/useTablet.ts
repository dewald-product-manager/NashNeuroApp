import { useWindowDimensions } from 'react-native';

/** Android's "medium" window class. South Africa's most common tablet is 601 dp wide upright. */
const TABLET_WIDTH = 600;

/** True when there is room for a side rail and two columns. Follows rotation and split screen. */
export const useTablet = () => useWindowDimensions().width >= TABLET_WIDTH;
