import { useState } from "preact/hooks";
import { CharacterRole, LocalBook, RelationType } from "../models/types";
import {
  CUSTOM_PALETTE,
  DEFAULT_ROLES,
  GraphEdge,
  GraphNode,
  RELATION_TYPES,
} from "../data/characterGraphEngine";
import { TrashIcon } from "./Icons";

interface ImportFromBookModalProps {
  books: LocalBook[];
  onClose: () => void;
  onImport: (sourceBook: LocalBook) => void;
}

export function ImportFromBookModal({ books, onClose, onImport }: ImportFromBookModalProps) {
  return (
    <div
      class="sheet-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div class="sheet-card">
        <div class="sheet-header">
          <h3>Importar de outro livro</h3>
          <button type="button" class="icon-circle-btn" onClick={onClose} aria-label="Fechar">
            ✕
          </button>
        </div>
        {books.length === 0 ? (
          <p class="settings-sub">
            Nenhum outro livro na estante possui personagens cadastrados ainda.
          </p>
        ) : (
          <div class="records-list">
            {books.map((src) => (
              <button
                key={src.id}
                type="button"
                class="book-list-card"
                onClick={() => onImport(src)}
              >
                <div class="book-list-body">
                  <div class="book-list-top">
                    <strong class="book-serif-title" style={{ fontSize: "15px" }}>
                      {src.title}
                    </strong>
                    <span class="mini-pill status-reading">
                      {(src.characters || []).length} pers.
                    </span>
                  </div>
                  <span class="settings-sub">
                    {src.authors}
                    {src.seriesName ? ` · ${src.seriesName}` : ""}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

interface CharacterNodeModalProps {
  node: GraphNode;
  isExisting: boolean;
  customGroups: Array<{ name: string; color: string }>;
  onChange: (next: GraphNode) => void;
  onClose: () => void;
  onSave: (node: GraphNode) => void;
  onDelete: (id: number) => void;
}

export function CharacterNodeModal({
  node,
  isExisting,
  customGroups,
  onChange,
  onClose,
  onSave,
  onDelete,
}: CharacterNodeModalProps) {
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupColor, setNewGroupColor] = useState(CUSTOM_PALETTE[0]);

  return (
    <div
      class="sheet-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        class="sheet-card"
        onSubmit={(e) => {
          e.preventDefault();
          onSave(node);
        }}
      >
        <div class="sheet-header">
          <h3>{isExisting ? "Editar personagem" : "Novo personagem"}</h3>
          <button type="button" class="icon-circle-btn" onClick={onClose} aria-label="Fechar">
            ✕
          </button>
        </div>

        <div class="field">
          <label for="chName">Nome *</label>
          <input
            id="chName"
            required
            placeholder="Ex.: Sofia Amundsen"
            value={node.name}
            onInput={(e) => onChange({ ...node, name: (e.target as HTMLInputElement).value })}
            autoFocus
          />
        </div>

        <div class="field">
          <label for="chAlias">Apelido ou título</label>
          <input
            id="chAlias"
            placeholder="Ex.: 14 anos"
            value={node.alias}
            onInput={(e) => onChange({ ...node, alias: (e.target as HTMLInputElement).value })}
          />
        </div>

        <div class="field">
          <label>Papel / Grupo padrão</label>
          <div class="tag-wrap">
            {DEFAULT_ROLES.map((r) => {
              const sel = !node.customGroup && node.role === r.key;
              return (
                <button
                  key={r.key}
                  type="button"
                  class={`format-chip${sel ? " active" : ""}`}
                  onClick={() =>
                    onChange({
                      ...node,
                      role: r.key as CharacterRole,
                      customGroup: null,
                      customColorHex: null,
                    })
                  }
                >
                  <span
                    class="palette-swatch"
                    style={{ width: "8px", height: "8px", background: r.color }}
                  />
                  <span>{r.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div class="field">
          <label>Grupo personalizado</label>
          {customGroups.length > 0 && (
            <div class="tag-wrap" style={{ marginBottom: "6px" }}>
              {customGroups.map((g) => (
                <button
                  key={g.name}
                  type="button"
                  class={`format-chip${node.customGroup === g.name ? " active" : ""}`}
                  onClick={() =>
                    onChange({
                      ...node,
                      customGroup: g.name,
                      customColorHex: g.color,
                    })
                  }
                >
                  <span
                    class="palette-swatch"
                    style={{ width: "8px", height: "8px", background: g.color }}
                  />
                  <span>{g.name}</span>
                </button>
              ))}
            </div>
          )}
          <div class="inline-edit-row">
            <input
              placeholder="Criar grupo (ex.: Pré-Socráticos)"
              value={newGroupName}
              onInput={(e) => setNewGroupName((e.target as HTMLInputElement).value)}
            />
            <button
              type="button"
              class="btn btn-secondary btn-sm"
              onClick={() => {
                if (!newGroupName.trim()) return;
                onChange({
                  ...node,
                  customGroup: newGroupName.trim(),
                  customColorHex: newGroupColor,
                });
                setNewGroupName("");
              }}
            >
              Aplicar
            </button>
          </div>
          <div class="tag-wrap" style={{ marginTop: "6px" }}>
            {CUSTOM_PALETTE.map((hex) => (
              <button
                key={hex}
                type="button"
                class="palette-swatch"
                style={{
                  background: hex,
                  cursor: "pointer",
                  border:
                    newGroupColor === hex ? "2px solid var(--text)" : "2px solid transparent",
                }}
                onClick={() => setNewGroupColor(hex)}
                aria-label={`Cor ${hex}`}
              />
            ))}
          </div>
        </div>

        <div class="field">
          <label for="chDesc">Descrição e anotações</label>
          <textarea
            id="chDesc"
            rows={3}
            placeholder="Detalhes sobre o personagem..."
            value={node.description}
            onInput={(e) =>
              onChange({
                ...node,
                description: (e.target as HTMLTextAreaElement).value,
              })
            }
          />
        </div>

        <div class="sheet-footer">
          {isExisting ? (
            <button
              type="button"
              class="btn btn-danger btn-sm"
              onClick={() => onDelete(node.id)}
            >
              <TrashIcon size={14} />
              <span>Excluir</span>
            </button>
          ) : (
            <span />
          )}
          <button type="submit" class="btn btn-primary">
            Salvar personagem
          </button>
        </div>
      </form>
    </div>
  );
}

interface CharacterEdgeModalProps {
  edge: GraphEdge;
  nodes: GraphNode[];
  onChange: (next: GraphEdge) => void;
  onClose: () => void;
  onSave: (edge: GraphEdge) => void;
  onDelete: (id: number) => void;
}

export function CharacterEdgeModal({
  edge,
  nodes,
  onChange,
  onClose,
  onSave,
  onDelete,
}: CharacterEdgeModalProps) {
  return (
    <div
      class="sheet-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        class="sheet-card"
        onSubmit={(e) => {
          e.preventDefault();
          onSave(edge);
        }}
      >
        <div class="sheet-header">
          <h3>Editar relação</h3>
          <button type="button" class="icon-circle-btn" onClick={onClose} aria-label="Fechar">
            ✕
          </button>
        </div>

        <div class="rel-swap-grid">
          <div class="field">
            <label>De</label>
            <select
              value={String(edge.fromId)}
              onChange={(e) =>
                onChange({
                  ...edge,
                  fromId: Number((e.target as HTMLSelectElement).value),
                })
              }
            >
              {nodes.map((n) => (
                <option key={n.id} value={String(n.id)}>
                  {n.name}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            class="icon-circle-btn"
            title="Inverter direção"
            aria-label="Inverter direção"
            onClick={() =>
              onChange({
                ...edge,
                fromId: edge.toId,
                toId: edge.fromId,
              })
            }
          >
            ⇄
          </button>
          <div class="field">
            <label>Para</label>
            <select
              value={String(edge.toId)}
              onChange={(e) =>
                onChange({
                  ...edge,
                  toId: Number((e.target as HTMLSelectElement).value),
                })
              }
            >
              {nodes.map((n) => (
                <option key={n.id} value={String(n.id)}>
                  {n.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div class="field">
          <label for="relLbl">Rótulo da relação</label>
          <input
            id="relLbl"
            value={edge.label}
            placeholder="Ex.: visões opostas, mentor de..."
            onInput={(e) => onChange({ ...edge, label: (e.target as HTMLInputElement).value })}
          />
        </div>

        <div class="field">
          <label>Tipo / cor da linha</label>
          <div class="tag-wrap">
            {RELATION_TYPES.map((t) => (
              <button
                key={t.key}
                type="button"
                class={`format-chip${edge.relationType === t.key ? " active" : ""}`}
                onClick={() => onChange({ ...edge, relationType: t.key as RelationType })}
              >
                <span
                  class="palette-swatch"
                  style={{ width: "8px", height: "8px", background: t.color }}
                />
                <span>{t.label}</span>
              </button>
            ))}
          </div>
        </div>

        <label class="check-pill">
          <input
            type="checkbox"
            checked={edge.isDirected}
            onChange={(e) =>
              onChange({
                ...edge,
                isDirected: (e.target as HTMLInputElement).checked,
              })
            }
          />
          <span>Relação direcionada (A → B)</span>
        </label>

        <div class="sheet-footer">
          <button
            type="button"
            class="btn btn-danger btn-sm"
            onClick={() => onDelete(edge.id)}
          >
            Remover relação
          </button>
          <button type="submit" class="btn btn-primary">
            Salvar relação
          </button>
        </div>
      </form>
    </div>
  );
}
