import type { GameViewProps } from '../types';
import { TurnBoard } from './TurnBoard';

export default function Connect4View({ m }: GameViewProps) {
  return <TurnBoard m={m} kind="columns" />;
}
