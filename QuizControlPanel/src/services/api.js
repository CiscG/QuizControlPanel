const API_URL = import.meta.env.VITE_API_URL;

async function request(endpoint, options = {}) {
    const response = await fetch(`${API_URL}${endpoint}`, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...options.headers
        }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(data.error || "Erro na comunicação com o servidor.");
    }

    return data;
}

export const api = {
    getQuizzes() {
        return request("/quizzes");
    },

    getQuiz(id) {
        return request(`/quizzes/${id}`);
    },

    createQuiz(title, description) {
        return request("/quizzes", {
            method: "POST",
            body: JSON.stringify({
                title,
                description
            })
        });
    },

    addQuestion(quizId, question) {
        return request(`/quizzes/${quizId}/questions`, {
            method: "POST",
            body: JSON.stringify(question)
        });
    },

    deleteQuiz(id) {
        return request(`/quizzes/${id}`, {
            method: "DELETE"
        });
    }
};
