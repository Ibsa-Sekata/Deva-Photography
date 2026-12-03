import { Routes, Route } from 'react-router-dom';
import { Toaster } from 'sonner';
import HomePage from './pages/HomePage';

function App() {
  return (
    <>
      {/* Global toast notifications */}
      <Toaster position="top-right" richColors />

      <Routes>
        <Route path="/" element={<HomePage />} />
      </Routes>
    </>
  );
}

export default App;
