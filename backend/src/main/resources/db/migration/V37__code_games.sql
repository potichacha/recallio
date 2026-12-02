-- Les parties à code (ADR 0080) : une partie live hors de tout groupe, sur un ou plusieurs sujets. Son résultat se garde
-- dans les mêmes tables que celui d'une partie de groupe (ADR 0023).

-- Une partie à code n'a pas de groupe : c'est ce qui la distingue.
ALTER TABLE live_game ALTER COLUMN group_id DROP NOT NULL;

-- Tous les sujets de la partie. subject_slug reste, et porte le premier : la version précédente du code l'écrit et le
-- lit encore. Une ligne qu'elle écrirait pendant le déploiement garde un tableau vide, lu comme son seul sujet.
ALTER TABLE live_game ADD COLUMN subject_slugs text[] NOT NULL DEFAULT '{}';
UPDATE live_game SET subject_slugs = ARRAY[subject_slug];

-- Les parties d'un compte : pour l'export de ses données et la page « Bêta ».
CREATE INDEX live_game_player_user_idx ON live_game_player (user_id);
