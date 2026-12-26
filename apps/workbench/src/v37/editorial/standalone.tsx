import { createRoot } from 'react-dom/client';
import EditorialStudio from './EditorialStudio';

document.addEventListener('dragover', (e) => e.preventDefault());
document.addEventListener('drop', (e) => e.preventDefault());
const initialId = new URLSearchParams(location.search).get('template') ?? 'ark-chronos';
createRoot(document.getElementById('root')!).render(<EditorialStudio standalone initialId={initialId} />);
