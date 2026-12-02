-- Les amis (ADR 0081) : des amitiés ouvertes par un lien d'invitation, et des quêtes à deux. La série à deux et la ligue
-- de la semaine se calculent à la lecture : elles n'ont pas de table. Comme les autres modules, pas de clé étrangère
-- vers les utilisateurs (ADR 0001).

-- Une amitié : réciproque, sous un seul identifiant.
CREATE TABLE friendship (
    id         uuid        PRIMARY KEY,
    created_at timestamptz NOT NULL
);

-- Ses deux côtés : une ligne par ami, pour lire les amis d'un compte sans chercher dans deux colonnes. La clé primaire
-- interdit d'être deux fois l'ami de la même personne.
CREATE TABLE friendship_member (
    friendship_id uuid NOT NULL REFERENCES friendship (id) ON DELETE CASCADE,
    user_id       uuid NOT NULL,
    friend_id     uuid NOT NULL CHECK (friend_id <> user_id),
    PRIMARY KEY (user_id, friend_id)
);

CREATE INDEX friendship_member_friendship_id_idx ON friendship_member (friendship_id);

-- Le lien d'invitation d'un compte : un seul à la fois. Le jeton lui-même n'est pas gardé, seulement son empreinte
-- SHA-256 (ADR 0079). Révoquer le lien efface la ligne ; en créer un autre la remplace.
CREATE TABLE friend_invitation (
    user_id    uuid        PRIMARY KEY,
    token_hash text        NOT NULL UNIQUE,
    created_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL
);

-- Les liens ratés d'un compte, contre l'essai à la chaîne : une ligne par compte, une fenêtre et son compteur.
CREATE TABLE friend_invitation_attempt (
    user_id           uuid        PRIMARY KEY,
    window_started_at timestamptz NOT NULL,
    failures          integer     NOT NULL CHECK (failures > 0)
);

-- Une quête à deux : proposée par l'un des deux amis pour une semaine, acceptée par l'autre. Elle part avec l'amitié.
-- Sa progression n'est pas gardée : elle se relit dans l'activité de la semaine des deux amis.
CREATE TABLE duo_quest (
    id            uuid        PRIMARY KEY,
    friendship_id uuid        NOT NULL REFERENCES friendship (id) ON DELETE CASCADE,
    proposer_id   uuid        NOT NULL,
    partner_id    uuid        NOT NULL CHECK (partner_id <> proposer_id),
    kind          text        NOT NULL CHECK (kind IN ('LESSONS', 'REVIEWS', 'HELD_DAYS')),
    -- Le lundi de sa semaine.
    week_start    date        NOT NULL,
    proposed_at   timestamptz NOT NULL,
    accepted_at   timestamptz,
    completed_at  timestamptz
);

CREATE INDEX duo_quest_friendship_id_idx ON duo_quest (friendship_id);
CREATE INDEX duo_quest_partner_id_idx ON duo_quest (partner_id, week_start);
-- Les quêtes acceptées sur une période, pour la page « Bêta ».
CREATE INDEX duo_quest_accepted_at_idx ON duo_quest (accepted_at);

-- Qui est engagé dans quelle quête : celui qui la propose dès la proposition, son ami à l'acceptation. La clé primaire
-- fait la règle : un compte n'a qu'une quête à deux par semaine.
CREATE TABLE duo_quest_member (
    quest_id   uuid NOT NULL REFERENCES duo_quest (id) ON DELETE CASCADE,
    user_id    uuid NOT NULL,
    week_start date NOT NULL,
    PRIMARY KEY (user_id, week_start)
);

CREATE INDEX duo_quest_member_quest_id_idx ON duo_quest_member (quest_id);
