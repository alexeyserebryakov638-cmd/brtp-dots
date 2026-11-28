import React from "react";
import { Link, NavLink } from "react-router-dom";
import { useOnlineCount } from "../game/useOnline";

const links = [
  { to: "/games", label: "По локальной сети" },
  { to: "/play", label: "На одном компьютере" },
  { to: "/rules", label: "Правила" },
];

interface HeaderProps {
  playerId: string;
}

/** Общая навигация приложения и счётчик игроков онлайн. */
const Header: React.FC<HeaderProps> = ({ playerId }) => {
  const online = useOnlineCount(playerId);

  return (
    <header className="header">
      {/* Название — ссылка на главную (список партий). */}
      <Link to="/" className="header-title">
        Территории
      </Link>
      <p className="online" title="Игроки, активные в локальной сети">
        <span className="online-dot" />
        Онлайн: {online}
      </p>
      <nav className="header-nav">
        {links.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            className={({ isActive }) => (isActive ? "header-link active" : "header-link")}
          >
            {link.label}
          </NavLink>
        ))}
      </nav>
    </header>
  );
};

export default Header;