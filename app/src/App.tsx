import React from "react";
import { BrowserRouter as Router, Navigate, Route, Routes } from "react-router-dom";
import Header from "./components/Header";
import GameList from "./components/GameList";
import GameScreen from "./components/GameScreen";
import HotSeatGame from "./components/HotSeatGame";
import Rules from "./components/Rules";
import { usePlayer } from "./game/usePlayer";

const App: React.FC = () => {
  // Идентификатор нужен и шапке: по нему считается онлайн.
  const { player } = usePlayer();

  return (
    <Router>
      <Header playerId={player.id} />
      <main className="container">
        <Routes>
          <Route path="/games" element={<GameList />} />
          <Route path="/games/:id" element={<GameScreen />} />
          <Route path="/play" element={<HotSeatGame />} />
          <Route path="/rules" element={<Rules />} />
          <Route path="*" element={<Navigate to="/games" replace />} />
        </Routes>
      </main>
    </Router>
  );
};

export default App;