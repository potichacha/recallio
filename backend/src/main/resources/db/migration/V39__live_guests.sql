-- Jouer sans compte (ADR 0082) : un invité prend place dans une partie à code avec un pseudo, sans compte. Sa ligne
-- reste dans le résultat de la partie, pour que le classement soit entier, mais elle ne garde rien de lui : display_name
-- vaut « Invité », et user_id est l'identifiant de sa place, tiré pour la partie, qui ne désigne aucun compte.

-- Ce qui distingue la ligne d'un invité de celle d'un compte : elle ne se compte pas parmi les comptes, ne s'exporte
-- pas, ne s'efface pas. La version précédente du code n'écrit pas la colonne : ses lignes sont celles de comptes.
ALTER TABLE live_game_player ADD COLUMN guest boolean NOT NULL DEFAULT false;
