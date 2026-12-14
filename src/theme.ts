import { useColorScheme } from 'react-native';

const dark = { bg: '#0f1115', card: '#1a1d24', text: '#f2f3f5', dim: '#9aa0ab', line: '#2c313b' };
const light = { bg: '#f4f5f7', card: '#ffffff', text: '#14161a', dim: '#5f6672', line: '#dde0e6' };
export const tone = { green: '#2fbf71', red: '#ef5350', cyan: '#29b6f6', orange: '#ffa726', yellow: '#fdd835', grey: '#8a8f99' };
export const useTheme = () => (useColorScheme() === 'light' ? light : dark);
