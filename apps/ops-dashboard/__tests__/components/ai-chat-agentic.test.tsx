import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { AIChatAgentic } from '@/components/ai-chat-agentic';

const mockStream = jest.fn();

jest.mock('@agentic-kit/chat', () => ({
  OllamaAdapter: class {
    createModel(id: string) {
      return { id };
    }
  },
  stream: (...args: unknown[]) => mockStream(...args),
}));
jest.mock('@/components/agent-manager-agentic', () => ({ AgentManagerAgentic: () => null }));
jest.mock('react-markdown', () => ({ __esModule: true, default: ({ children }) => children }));
jest.mock('remark-gfm', () => ({ __esModule: true, default: () => {} }));
jest.mock('react-syntax-highlighter', () => ({ Prism: () => null }));
jest.mock('react-syntax-highlighter/dist/esm/styles/prism', () => ({ vscDarkPlus: {} }));

function sendMessage() {
  render(
    <AIChatAgentic
      isOpen
      onToggle={jest.fn()}
      width={400}
      onWidthChange={jest.fn()}
      layoutMode="floating"
      onLayoutModeChange={jest.fn()}
    />
  );
  const input = screen.getByPlaceholderText('Message ollama...');
  fireEvent.change(input, { target: { value: 'Hello' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  return input;
}

function savedMessages() {
  return JSON.parse(localStorage.getItem('ai-chat-messages') ?? '[]');
}

beforeEach(() => {
  localStorage.clear();
  mockStream.mockReset();
  Element.prototype.scrollIntoView = jest.fn();
});

it('renders text deltas before saving the complete reply', async () => {
  let resume: () => void = () => {};
  const pending = new Promise<void>((resolve) => { resume = resolve; });
  mockStream.mockImplementation(async function* () {
    yield { type: 'text_delta', delta: 'Hi' };
    await pending;
    yield { type: 'thinking_delta', delta: 'hidden' };
    yield { type: 'text_delta', delta: ' there' };
  });

  sendMessage();
  expect(await screen.findByText('Hi')).toBeInTheDocument();
  expect(savedMessages()).toHaveLength(1);
  expect(mockStream).toHaveBeenCalledWith({ id: 'mistral' }, {
    messages: [{ role: 'user', content: 'Hello', timestamp: expect.any(Number) }],
  });

  resume();
  expect(await screen.findByText('Hi there')).toBeInTheDocument();
  await waitFor(() => expect(savedMessages()).toEqual([
    expect.objectContaining({ role: 'user', content: 'Hello' }),
    expect.objectContaining({ role: 'assistant', content: 'Hi there', provider: 'ollama' }),
  ]));
});

it('does not save an assistant message for an empty stream', async () => {
  mockStream.mockImplementation(async function* () {
    yield { type: 'done' };
  });

  const input = sendMessage();
  fireEvent.change(input, { target: { value: 'Another message' } });
  await waitFor(() => expect(screen.getAllByRole('button').at(-1)).toBeEnabled());
  expect(savedMessages()).toEqual([expect.objectContaining({ role: 'user' })]);
});

it('clears an incomplete reply and displays the error when the stream fails', async () => {
  mockStream.mockImplementation(async function* () {
    yield { type: 'text_delta', delta: 'Incomplete reply' };
    yield { type: 'error', error: { errorMessage: 'Ollama is unavailable' } };
  });
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
  try {
    sendMessage();
    expect(await screen.findByText('An error occurred. Please try again.')).toBeInTheDocument();
    expect(screen.queryByText('Incomplete reply')).not.toBeInTheDocument();
    expect(savedMessages()).toEqual([expect.objectContaining({ role: 'user' })]);
  } finally {
    consoleError.mockRestore();
  }
});
