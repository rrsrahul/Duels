import type { ComponentType } from 'react';
import type { MatchView } from '../store';

export interface GameViewProps {
  m: MatchView;
}

export interface ClientGame {
  View: ComponentType<GameViewProps>;
}
