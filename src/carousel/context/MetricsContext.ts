import { createContext } from 'react';
import type { TileReporter } from '../core/metrics';

export const MetricsContext = createContext<TileReporter | null>(null);
