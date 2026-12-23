import type { GameViewProps } from '../types';
import { TurnBoard } from './TurnBoard';

export default function TicTacToeView({ m }: GameViewProps) {
  return <TurnBoard m={m} kind="cells" />;
}
