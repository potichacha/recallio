package com.recallio.friend.domain;

/** Où en est une quête à deux (ADR 0081). Le nom sort dans l'API : ne pas renommer une valeur existante. */
public enum DuoQuestStatus {
    /** Proposée : elle attend l'accord de l'ami. */
    PROPOSED,
    /** Acceptée : les deux y contribuent. */
    ACTIVE,
    /** L'objectif est atteint, l'XP est attribuée. */
    COMPLETED
}
