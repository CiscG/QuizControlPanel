import { useEffect, useRef, useState } from "react";
import { api } from "./services/api";
import { createWebSocket } from "./services/websocket";
import "./App.css";

const emptyQuestion = {
    text: "",
    timeLimit: 20,
    options: [
        { text: "", isCorrect: true },
        { text: "", isCorrect: false },
        { text: "", isCorrect: false },
        { text: "", isCorrect: false }
    ]
};

function App() {
    const [quizzes, setQuizzes] = useState([]);
    const [selectedQuiz, setSelectedQuiz] = useState(null);

    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");

    const [questionForm, setQuestionForm] = useState(emptyQuestion);

    const [room, setRoom] = useState(null);
    const [players, setPlayers] = useState([]);
    const [currentQuestion, setCurrentQuestion] = useState(null);
    const [questionResult, setQuestionResult] = useState(null);
    const [ranking, setRanking] = useState([]);
    const [gameFinished, setGameFinished] = useState(false);

    const [socketStatus, setSocketStatus] = useState("disconnected");
    const [message, setMessage] = useState("");

    const socketRef = useRef(null);

    async function loadQuizzes() {
        try {
            const data = await api.getQuizzes();
            setQuizzes(data);
        } catch (error) {
            setMessage(error.message);
        }
    }

    useEffect(() => {
        loadQuizzes();

        return () => {
            socketRef.current?.close();
        };
    }, []);

    async function selectQuiz(id) {
        if (!id) {
            setSelectedQuiz(null);
            return;
        }

        try {
            const quiz = await api.getQuiz(id);
            setSelectedQuiz(quiz);
        } catch (error) {
            setMessage(error.message);
        }
    }

    async function handleCreateQuiz(event) {
        event.preventDefault();

        try {
            const quiz = await api.createQuiz(title, description);

            setTitle("");
            setDescription("");

            await loadQuizzes();
            await selectQuiz(quiz.id);

            setMessage("Questionário criado com sucesso.");
        } catch (error) {
            setMessage(error.message);
        }
    }

    function updateOption(index, field, value) {
        setQuestionForm(previous => ({
            ...previous,
            options: previous.options.map((option, i) => {
                if (field === "isCorrect") {
                    return {
                        ...option,
                        isCorrect: i === index
                    };
                }

                return i === index
                    ? { ...option, text: value }
                    : option;
            })
        }));
    }

    async function handleAddQuestion(event) {
        event.preventDefault();

        if (!selectedQuiz) {
            return;
        }

        try {
            const updatedQuiz = await api.addQuestion(
                selectedQuiz.id,
                questionForm
            );

            setSelectedQuiz(updatedQuiz);
            setQuestionForm(emptyQuestion);

            await loadQuizzes();

            setMessage("Pergunta adicionada com sucesso.");
        } catch (error) {
            setMessage(error.message);
        }
    }

    function handleSocketMessage(message) {
        const { type, payload } = message;

        switch (type) {
            case "room:created":
                setRoom(payload);
                setPlayers([]);
                setCurrentQuestion(null);
                setQuestionResult(null);
                setRanking([]);
                setGameFinished(false);
                setMessage("Sala criada. Compartilhe o PIN com os jogadores.");
                break;

            case "room:updated":
                setPlayers(payload.players || []);
                break;

            case "question:started":
                setCurrentQuestion(payload);
                setQuestionResult(null);
                setMessage(`Pergunta ${payload.index} de ${payload.total}`);
                break;

            case "question:result":
                setQuestionResult(payload);
                setRanking(payload.ranking || []);
                break;

            case "game:finished":
                setGameFinished(true);
                setRanking(payload.ranking || []);
                setMessage("Partida finalizada.");
                break;

            case "room:closed":
                setRoom(null);
                setPlayers([]);
                setCurrentQuestion(null);
                setQuestionResult(null);
                setGameFinished(false);
                setMessage("Sala encerrada.");
                break;

            case "error":
                setMessage(payload.message);
                break;

            default:
                console.log("Evento recebido:", message);
        }
    }

    function sendWs(type, payload = {}) {
        try {
            const currentSocket = socketRef.current;

            if (currentSocket?.readyState === WebSocket.OPEN) {
                currentSocket.send(type, payload);
                return;
            }

            if (currentSocket?.readyState === WebSocket.CONNECTING) {
                setMessage("A conexão ainda está sendo estabelecida.");
                return;
            }

            const socket = createWebSocket(
                handleSocketMessage,
                setSocketStatus
            );

            socketRef.current = socket;

            // Envia o primeiro evento somente após conectar.
            const checkConnection = setInterval(() => {
                if (socket.readyState === WebSocket.OPEN) {
                    clearInterval(checkConnection);
                    socket.send(type, payload);
                }

                if (socket.readyState === WebSocket.CLOSED) {
                    clearInterval(checkConnection);
                    setMessage("Não foi possível conectar ao WebSocket.");
                }
            }, 100);

        } catch (error) {
            setMessage(error.message);
        }
    }

    function createRoom() {
        if (!selectedQuiz) {
            setMessage("Selecione um questionário.");
            return;
        }

        if (selectedQuiz.questions.length === 0) {
            setMessage("Adicione perguntas antes de criar uma sala.");
            return;
        }

        sendWs("room:create", {
            quizId: selectedQuiz.id
        });
    }

    function startGame() {
        sendWs("game:start");
    }

    function nextQuestion() {
        sendWs("game:next");
    }

    function closeRoom() {
        sendWs("room:close");
    }

    return (
        <main className="container">
            <header className="header">
                <div>
                    <h1>Quiz Control Panel</h1>
                    <p>Gerenciamento de questionários e partidas</p>
                </div>

                <span className={`connection ${socketStatus}`}>
                    WebSocket: {socketStatus}
                </span>
            </header>

            {message && (
                <div className="message">
                    {message}
                    <button onClick={() => setMessage("")}>
                        Fechar
                    </button>
                </div>
            )}

            <section className="panel">
                <h2>Criar questionário</h2>

                <form onSubmit={handleCreateQuiz}>
                    <input
                        value={title}
                        onChange={e => setTitle(e.target.value)}
                        placeholder="Nome do questionário"
                        required
                        maxLength={100}
                    />

                    <textarea
                        value={description}
                        onChange={e => setDescription(e.target.value)}
                        placeholder="Descrição"
                    />

                    <button type="submit">
                        Criar questionário
                    </button>
                </form>
            </section>

            <section className="panel">
                <h2>Selecionar questionário</h2>

                <select
                    value={selectedQuiz?.id || ""}
                    onChange={e => selectQuiz(e.target.value)}
                >
                    <option value="">Selecione um questionário</option>

                    {quizzes.map(quiz => (
                        <option key={quiz.id} value={quiz.id}>
                            {quiz.title}
                        </option>
                    ))}
                </select>

                {selectedQuiz && (
                    <>
                        <h3>{selectedQuiz.title}</h3>

                        <p>{selectedQuiz.description}</p>

                        <p>
                            {selectedQuiz.questions.length} pergunta(s)
                        </p>

                        <div className="questions">
                            {selectedQuiz.questions.map((question, index) => (
                                <div className="question-item" key={question.id}>
                                    <strong>
                                        {index + 1}. {question.text}
                                    </strong>

                                    <small>
                                        {question.time_limit} segundos
                                    </small>

                                    {question.options.map(option => (
                                        <div key={option.id}>
                                            {option.text}
                                        </div>
                                    ))}
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </section>

            {selectedQuiz && (
                <section className="panel">
                    <h2>Adicionar pergunta</h2>

                    <form onSubmit={handleAddQuestion}>
                        <textarea
                            value={questionForm.text}
                            onChange={e => setQuestionForm({
                                ...questionForm,
                                text: e.target.value
                            })}
                            placeholder="Digite a pergunta"
                            required
                        />

                        <label>Tempo para responder (segundos)</label>

                        <input
                            type="number"
                            min="5"
                            max="120"
                            value={questionForm.timeLimit}
                            onChange={e => setQuestionForm({
                                ...questionForm,
                                timeLimit: Number(e.target.value)
                            })}
                        />

                        <h3>Alternativas</h3>

                        {questionForm.options.map((option, index) => (
                            <div className="option-form" key={index}>
                                <input
                                    value={option.text}
                                    onChange={e => updateOption(
                                        index,
                                        "text",
                                        e.target.value
                                    )}
                                    placeholder={`Alternativa ${index + 1}`}
                                    required
                                />

                                <label>
                                    <input
                                        type="radio"
                                        name="correctOption"
                                        checked={option.isCorrect}
                                        onChange={() => updateOption(
                                            index,
                                            "isCorrect",
                                            true
                                        )}
                                    />

                                    Correta
                                </label>
                            </div>
                        ))}

                        <button type="submit">
                            Adicionar pergunta
                        </button>
                    </form>
                </section>
            )}

            <section className="panel">
                <h2>Controle multiplayer</h2>

                {!room ? (
                    <button
                        onClick={createRoom}
                        disabled={!selectedQuiz}
                    >
                        Criar sala
                    </button>
                ) : (
                    <>
                        <div className="room-pin">
                            <span>PIN da partida</span>
                            <strong>{room.pin}</strong>
                            <p>{room.quizTitle}</p>
                        </div>

                        <h3>Jogadores conectados: {players.length}</h3>

                        {players.map(player => (
                            <div className="player" key={player.id}>
                                <span>{player.name}</span>
                                <strong>{player.score} pontos</strong>
                            </div>
                        ))}

                        {!currentQuestion && !questionResult && !gameFinished && (
                            <button onClick={startGame}>
                                Iniciar partida
                            </button>
                        )}

                        {currentQuestion && (
                            <div className="question-live">
                                <h3>
                                    Pergunta {currentQuestion.index} de{" "}
                                    {currentQuestion.total}
                                </h3>

                                <p>{currentQuestion.text}</p>
                                <small>
                                    Tempo: {currentQuestion.timeLimit} segundos
                                </small>
                            </div>
                        )}

                        {questionResult && (
                            <div className="result">
                                <h3>Resultado da pergunta</h3>

                                <p>
                                    Alternativa correta:{" "}
                                    {questionResult.correctOptionId}
                                </p>

                                {questionResult.results.map(result => (
                                    <div key={result.playerId}>
                                        {result.name}:{" "}
                                        {result.isCorrect
                                            ? "Correto"
                                            : "Incorreto"}{" "}
                                        (+{result.points})
                                    </div>
                                ))}

                                <button onClick={nextQuestion}>
                                    Próxima pergunta
                                </button>
                            </div>
                        )}

                        {gameFinished && (
                            <div className="result">
                                <h3>Partida finalizada</h3>

                                {ranking.map((player, index) => (
                                    <div key={player.id}>
                                        {index + 1}º - {player.name} —{" "}
                                        {player.score} pontos
                                    </div>
                                ))}
                            </div>
                        )}

                        <button
                            className="danger"
                            onClick={closeRoom}
                        >
                            Encerrar sala
                        </button>
                    </>
                )}
            </section>
        </main>
    );
}

export default App;
