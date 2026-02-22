import { useRef, useState, useEffect } from "react";
import Editor from "@monaco-editor/react";
import * as Y from "yjs";
import { WebsocketProvider } from "y-websocket";
import { MonacoBinding } from "y-monaco";

export default function App() {
  const editorRef = useRef(null);
  const bindingRef = useRef(null);
  const providerRef = useRef(null);
  const ydocRef = useRef(null);
  const decorationsRef = useRef([]);
  const [users, setUsers] = useState([]);

  // ✅ Generate user only ONCE
  const userRef = useRef({
    name: "User-" + Math.floor(Math.random() * 1000),
    color:
      "#" + Math.floor(Math.random() * 16777215).toString(16),
  });

  function handleEditorDidMount(editor, monaco) {
    editorRef.current = editor;

    const ydoc = new Y.Doc();
    ydocRef.current = ydoc;

    const provider = new WebsocketProvider(
      "ws://localhost:1234",
      "global-room",
      ydoc
    );

    providerRef.current = provider;

    const ytext = ydoc.getText("monaco");

    // ✅ SET LOCAL USER
    provider.awareness.setLocalState({
      user: userRef.current,
    });

    // ✅ TRACK CURSOR MOVEMENT
    editor.onDidChangeCursorSelection((e) => {
      provider.awareness.setLocalStateField("selection", {
        start: {
          lineNumber: e.selection.startLineNumber,
          column: e.selection.startColumn,
        },
        end: {
          lineNumber: e.selection.endLineNumber,
          column: e.selection.endColumn,
        },
      });
    });

    // ✅ AWARENESS CHANGE
    provider.awareness.on("change", () => {
      const states = Array.from(
        provider.awareness.getStates().values()
      );

      const activeUsers = states
        .map((state) => state.user)
        .filter(Boolean);

      setUsers(activeUsers);

      renderRemoteCursors(monaco);
    });

    const model = editor.getModel();

    if (model) {
      bindingRef.current = new MonacoBinding(
        ytext,
        model,
        new Set([editor]),
        provider.awareness
      );
    }

    // 🔥 RENDER REMOTE CURSORS
    function renderRemoteCursors(monacoInstance) {
      const provider = providerRef.current;
      if (!provider) return;

      const states = provider.awareness.getStates();
      const newDecorations = [];

      states.forEach((state, clientId) => {
        if (!state) return;
        if (clientId === provider.awareness.clientID) return;
        if (!state.selection) return;

        const { start, end } = state.selection;
        const color = state.user?.color || "red";

        newDecorations.push({
          range: new monacoInstance.Range(
            start.lineNumber,
            start.column,
            end.lineNumber,
            end.column
          ),
          options: {
            className: "remote-selection",
            beforeContentClassName: "remote-cursor",
            stickiness:
              monacoInstance.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges,
          },
        });
      });

      decorationsRef.current = editor.deltaDecorations(
        decorationsRef.current,
        newDecorations
      );
    }
  }

  // ✅ CLEANUP
  useEffect(() => {
    return () => {
      bindingRef.current?.destroy();
      providerRef.current?.destroy();
      ydocRef.current?.destroy();
    };
  }, []);

  return (
    <div style={{ height: "100vh", width: "100vw" }}>
      {/* 👥 ONLINE USERS BAR */}
      <div
        style={{
          display: "flex",
          gap: "10px",
          padding: "6px 10px",
          background: "#1e1e1e",
          color: "white",
          fontSize: "14px",
        }}
      >
        {users.map((user, i) => (
          <span key={i} style={{ color: user.color }}>
            ● {user.name}
          </span>
        ))}
      </div>

      <Editor
        height="calc(100% - 32px)"
        defaultLanguage="javascript"
        defaultValue="// Type here"
        
        onMount={handleEditorDidMount}
      />
    </div>
  );
}