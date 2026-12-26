import { requireChatGPTUser } from '../chatgpt-auth';
import PlayerApp from './player-app';
export const dynamic = 'force-dynamic';
export default async function AppPage() { await requireChatGPTUser('/app'); return <PlayerApp />; }
