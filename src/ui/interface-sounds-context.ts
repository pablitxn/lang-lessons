import { createContext, useContext } from 'react';
import type { createInterfaceSounds } from '../platform/interface-sounds';

export const InterfaceSounds = createContext<ReturnType<typeof createInterfaceSounds> | null>(null);
export const useInterfaceSounds = () => useContext(InterfaceSounds);
