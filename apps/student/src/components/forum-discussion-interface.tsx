import { ArrowLeft, Check, MessageCircle, Pencil, Send, Trash2, Users, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  createDiscussionPost,
  deleteDiscussionPost,
  deleteForumDiscussion,
  getDiscussionPosts,
  getForumDiscussion,
  updateDiscussionPost,
  updateForumDiscussion,
  type ForumDiscussion,
  type ForumPost,
} from "@/lib/api";
import { StudentPageSkeleton } from "./student-page-skeleton";
import { InitialsAvatar } from "../../../emerald-ui";

function formatPostTime(value?: string) {
  if (!value) return "Just now";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Just now"
    : date.toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function getIdentifier(value: unknown) {
  if (typeof value === "string" || typeof value === "number") return String(value);
  const record = asRecord(value);
  const id = record.id ?? record.user_id;
  return id === undefined || id === null ? "" : String(id);
}

function getPostUserId(post: ForumPost) {
  const raw = asRecord(post.raw);
  return (
    [post.user_id, raw.user_id, raw.user, raw.author, raw.created_by]
      .map(getIdentifier)
      .find(Boolean) ?? ""
  );
}

function getCurrentUserName(user: ForumDiscussionUser) {
  return (
    user.full_name?.trim() ||
    [user.first_name, user.second_name ?? user.last_name].filter(Boolean).join(" ") ||
    user.username?.trim() ||
    "You"
  );
}

function getPostAuthor(post: ForumPost, user: ForumDiscussionUser | null, currentUserId?: string) {
  if (currentUserId && getPostUserId(post) === currentUserId) {
    const role = user?.role?.trim().toLowerCase();
    if (role === "tutor" || role === "instructor") {
      return `${user ? getCurrentUserName(user) : "You"} · Tutor`;
    }
    if (role === "admin" || role === "administrator") {
      return `${user ? getCurrentUserName(user) : "You"} · Administrator`;
    }
    return "You";
  }
  const raw = asRecord(post.raw);
  const author = asRecord(raw.author ?? raw.user);
  const name = [
    raw.author_name,
    raw.full_name,
    author.full_name,
    author.name,
    [author.first_name, author.second_name ?? author.last_name]
      .filter((part): part is string => typeof part === "string")
      .join(" "),
    author.username,
  ].find(
    (candidate): candidate is string => typeof candidate === "string" && Boolean(candidate.trim()),
  );
  return name?.trim() ?? "Forum participant";
}

function getPostAvatar(post: ForumPost, fallbackAvatar?: string | null): string | null {
  const raw = asRecord(post.raw);
  const author = asRecord(raw.author ?? raw.user);
  const profile = asRecord(author.profile);
  const avatar = [
    raw.profile_image,
    raw.avatar,
    raw.avatar_url,
    raw.profile_picture,
    author.avatar,
    author.avatar_url,
    author.profile_image,
    author.profile_picture,
    profile.avatar,
    profile.avatar_url,
    fallbackAvatar,
  ].find((value): value is string => typeof value === "string" && Boolean(value.trim()));
  return avatar?.trim() ?? null;
}

function getCreatedPost(
  payload: unknown,
  discussionId: string,
  body: string,
  currentUserId?: string,
): ForumPost | null {
  const response = asRecord(payload);
  const post = asRecord(response.post ?? response);
  if (post.id === undefined || post.id === null) return null;
  const user = asRecord(post.user);
  const rawUserId = post.user_id;
  const postUserId =
    (typeof rawUserId === "object" && rawUserId !== null ? asRecord(rawUserId).id : rawUserId) ??
    user.id ??
    currentUserId;
  return {
    id: String(post.id),
    discussion_id: String(post.discussion_id ?? discussionId),
    user_id: postUserId === undefined ? undefined : String(postUserId),
    body: typeof post.body === "string" ? post.body : body,
    parent_id:
      post.parent_id === undefined || post.parent_id === null ? null : String(post.parent_id),
    created_at: typeof post.created_at === "string" ? post.created_at : new Date().toISOString(),
    raw: post,
  };
}

export type ForumDiscussionUser = {
  id?: string;
  username?: string;
  full_name?: string;
  first_name?: string;
  second_name?: string;
  last_name?: string;
  role?: string;
  avatar?: string | null;
};

export function ForumDiscussionInterface({
  discussionId,
  user,
  onBack,
}: {
  discussionId: string;
  user: ForumDiscussionUser | null;
  onBack: () => void;
}) {
  const currentUserId = user?.id;
  const [discussion, setDiscussion] = useState<ForumDiscussion | null>(null);
  const [posts, setPosts] = useState<ForumPost[]>([]);
  const [pendingPostId, setPendingPostId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [postDraft, setPostDraft] = useState("");
  const [busyAction, setBusyAction] = useState(false);
  const [reloadAttempt, setReloadAttempt] = useState(0);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const hasLoadedPostsRef = useRef(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([getForumDiscussion(discussionId), getDiscussionPosts(discussionId)])
      .then(([discussionData, postData]) => {
        if (!active) return;
        const sortedPosts = [...postData].sort(
          (left, right) => Date.parse(left.created_at ?? "") - Date.parse(right.created_at ?? ""),
        );
        setDiscussion(discussionData);
        setTitleDraft(discussionData.title);
        setPosts(sortedPosts);
      })
      .catch((cause: unknown) => {
        if (active)
          setError(cause instanceof Error ? cause.message : "Could not load this discussion.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [discussionId, reloadAttempt]);

  const latestPostId = posts[posts.length - 1]?.id;

  useEffect(() => {
    if (!loading && latestPostId) {
      messagesEndRef.current?.scrollIntoView({
        behavior: hasLoadedPostsRef.current ? "smooth" : "auto",
        block: "end",
      });
      hasLoadedPostsRef.current = true;
    }
  }, [latestPostId, loading]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    if (!body) return;
    const optimisticId = `pending-${Date.now()}`;
    const optimisticPost: ForumPost = {
      id: optimisticId,
      discussion_id: discussionId,
      user_id: user?.id,
      body,
      created_at: new Date().toISOString(),
      raw: {
        author_name: user?.full_name ?? user?.username ?? "You",
        avatar: user?.avatar,
      },
    };
    setSubmitting(true);
    setPendingPostId(optimisticId);
    setReplyError(null);
    setDraft("");
    setPosts((current) => [...current, optimisticPost]);
    try {
      const response = await createDiscussionPost(discussionId, body);
      const createdPost = getCreatedPost(response, discussionId, body, currentUserId);
      if (createdPost) {
        setPosts((current) =>
          current.map((post) => (post.id === optimisticId ? createdPost : post)),
        );
      } else {
        try {
          const refreshedPosts = await getDiscussionPosts(discussionId);
          refreshedPosts.sort(
            (left, right) => Date.parse(left.created_at ?? "") - Date.parse(right.created_at ?? ""),
          );
          const foundCreatedPost = refreshedPosts.some(
            (post) =>
              !posts.some((existingPost) => existingPost.id === post.id) &&
              post.body === body &&
              (!currentUserId || getPostUserId(post) === currentUserId),
          );
          setPosts(foundCreatedPost ? refreshedPosts : [...refreshedPosts, optimisticPost]);
        } catch (cause) {
          setReplyError(
            `Your reply was sent, but the conversation could not be refreshed: ${
              cause instanceof Error ? cause.message : "Unknown error"
            }`,
          );
        }
      }
    } catch (cause) {
      setPosts((current) => current.filter((post) => post.id !== optimisticId));
      setDraft(body);
      setReplyError(cause instanceof Error ? cause.message : "Could not post your reply.");
    } finally {
      setPendingPostId(null);
      setSubmitting(false);
    }
  }

  async function handleTitleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = titleDraft.trim();
    if (!discussion || !title) return;
    setBusyAction(true);
    setReplyError(null);
    try {
      await updateForumDiscussion(discussion.id, title);
      setDiscussion({ ...discussion, title });
      setTitleDraft(title);
      setEditingTitle(false);
    } catch (cause) {
      setReplyError(
        cause instanceof Error ? cause.message : "Could not update the discussion title.",
      );
    } finally {
      setBusyAction(false);
    }
  }

  async function handleDiscussionDelete() {
    if (!discussion || !window.confirm("Delete this discussion and its posts?")) return;
    setBusyAction(true);
    setReplyError(null);
    try {
      await deleteForumDiscussion(discussion.id);
      onBack();
    } catch (cause) {
      setReplyError(cause instanceof Error ? cause.message : "Could not delete the discussion.");
      setBusyAction(false);
    }
  }

  async function handlePostSave(postId: string) {
    const body = postDraft.trim();
    if (!body) return;
    setBusyAction(true);
    setReplyError(null);
    try {
      await updateDiscussionPost(postId, body);
      setPosts((current) => current.map((post) => (post.id === postId ? { ...post, body } : post)));
      setEditingPostId(null);
      setPostDraft("");
    } catch (cause) {
      setReplyError(cause instanceof Error ? cause.message : "Could not update your post.");
    } finally {
      setBusyAction(false);
    }
  }

  async function handlePostDelete(postId: string) {
    if (!window.confirm("Delete this post?")) return;
    setBusyAction(true);
    setReplyError(null);
    try {
      await deleteDiscussionPost(postId);
      setPosts((current) => current.filter((post) => post.id !== postId));
    } catch (cause) {
      setReplyError(cause instanceof Error ? cause.message : "Could not delete your post.");
    } finally {
      setBusyAction(false);
    }
  }

  const isDiscussionAuthor = Boolean(currentUserId && discussion?.created_by === currentUserId);

  if (loading) {
    return <StudentPageSkeleton variant="chat" />;
  }

  if (error || !discussion) {
    return (
      <section className="grid h-full min-h-0 w-full place-items-center border border-border bg-card p-8 text-center">
        <MessageCircle className="mx-auto h-9 w-9 text-muted-foreground" aria-hidden="true" />
        <h1 className="mt-3 text-lg font-semibold">Could not open this discussion</h1>
        <p role="alert" className="mt-2 max-w-lg text-sm text-destructive">
          {error ?? "The API did not return this discussion."}
        </p>
        <button
          type="button"
          onClick={() => setReloadAttempt((attempt) => attempt + 1)}
          className="mt-4 rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-secondary"
        >
          Try again
        </button>
        <button
          type="button"
          onClick={onBack}
          className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to course forums
        </button>
      </section>
    );
  }

  return (
    <section
      className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-card"
      aria-label="Discussion conversation"
    >
      <header className="flex shrink-0 items-center gap-3 bg-[#166534] px-3 py-3 text-white dark:bg-[#111b16] sm:px-6 sm:py-4">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to course forums"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-white/80 transition-colors hover:bg-white/10 hover:text-white sm:h-10 sm:w-10"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </button>
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 border-white/30 bg-white/10 text-xs font-semibold">
          {discussion.title
            .split(/\s+/)
            .slice(0, 2)
            .map((part) => part[0])
            .join("")
            .toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          {editingTitle ? (
            <form onSubmit={handleTitleSave} className="flex min-w-0 items-center gap-2">
              <input
                aria-label="Discussion title"
                value={titleDraft}
                onChange={(event) => setTitleDraft(event.target.value)}
                maxLength={120}
                required
                className="min-w-0 flex-1 rounded-md border border-white/30 bg-white/10 px-2 py-1 text-base text-white outline-none focus:ring-2 focus:ring-white/40"
              />
              <button
                type="submit"
                disabled={busyAction}
                aria-label="Save title"
                className="rounded p-1 hover:bg-white/10 disabled:opacity-50"
              >
                <Check className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingTitle(false);
                  setTitleDraft(discussion.title);
                }}
                aria-label="Cancel title edit"
                className="rounded p-1 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <>
              <h1 className="truncate text-base font-semibold sm:text-[22px]">
                {discussion.title}
              </h1>
              <p className="truncate text-xs text-white/70">Course forum</p>
            </>
          )}
        </div>
        <span className="hidden shrink-0 items-center gap-1.5 text-xs text-white/75 sm:inline-flex">
          <Users className="h-4 w-4" aria-hidden="true" />
          {posts.length} {posts.length === 1 ? "post" : "posts"}
        </span>
        {isDiscussionAuthor && !editingTitle && (
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setEditingTitle(true)}
              aria-label="Edit discussion title"
              className="rounded-full p-2 text-white/80 hover:bg-white/10 hover:text-white"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => void handleDiscussionDelete()}
              disabled={busyAction}
              aria-label="Delete discussion"
              className="rounded-full p-2 text-white/80 hover:bg-white/10 hover:text-white disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </header>

      <div className="flex min-h-0 flex-1 flex-col bg-card">
        <div
          className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-card p-3 sm:space-y-5 sm:p-6"
          aria-label="Discussion messages"
        >
          {posts.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              No messages yet. Start the conversation below.
            </p>
          ) : (
            posts.map((post) => {
              const isCurrentUser = Boolean(currentUserId && getPostUserId(post) === currentUserId);
              const author = getPostAuthor(post, user, currentUserId);
              const avatar = getPostAvatar(post, isCurrentUser ? user?.avatar : null);
              const isEditing = editingPostId === post.id;
              const isPending = pendingPostId === post.id;
              const isLocalOnly = post.id.startsWith("pending-");
              return (
                <div
                  key={post.id}
                  className={`flex w-full ${isCurrentUser ? "justify-end" : "justify-start"}`}
                >
                  <article
                    className={`relative min-w-0 max-w-[90%] rounded-xl px-3 py-2.5 sm:max-w-[75%] sm:px-4 sm:py-3 ${
                      isCurrentUser
                        ? "rounded-tr-sm bg-[#166534] text-white dark:bg-[#111b16]"
                        : "rounded-tl-sm border border-border bg-card text-foreground"
                    }`}
                  >
                    <div className="mb-1.5 flex items-center gap-2.5">
                      <InitialsAvatar name={author} src={avatar} size={28} />
                      <span className="text-xs font-semibold">{author}</span>
                      <time
                        className={`ml-auto text-[10px] ${isCurrentUser ? "text-white/70" : "text-muted-foreground"}`}
                      >
                        {isPending
                          ? "Sending..."
                          : isLocalOnly
                            ? "Sent"
                            : formatPostTime(post.created_at)}
                      </time>
                      {isCurrentUser && !isEditing && !isPending && !isLocalOnly && (
                        <span className="ml-1 flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPostId(post.id);
                              setPostDraft(post.body);
                            }}
                            aria-label="Edit your post"
                            className="rounded p-1 opacity-80 transition hover:bg-white/10 hover:opacity-100"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handlePostDelete(post.id)}
                            disabled={busyAction}
                            aria-label="Delete your post"
                            className="rounded p-1 opacity-80 transition hover:bg-white/10 hover:opacity-100 disabled:opacity-40"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </span>
                      )}
                    </div>
                    {isEditing ? (
                      <div className="space-y-2 pl-9">
                        <textarea
                          value={postDraft}
                          onChange={(event) => setPostDraft(event.target.value)}
                          rows={3}
                          maxLength={5000}
                          aria-label="Edit post text"
                          className="w-full resize-y rounded-md border border-white/30 bg-white/10 px-2 py-1.5 text-sm text-inherit outline-none focus:ring-2 focus:ring-white/40"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPostId(null);
                              setPostDraft("");
                            }}
                            className="rounded-md px-2 py-1 text-xs hover:bg-white/10"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => void handlePostSave(post.id)}
                            disabled={busyAction || !postDraft.trim()}
                            className="rounded-md bg-white/15 px-2 py-1 text-xs font-medium hover:bg-white/25 disabled:opacity-50"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="break-words whitespace-pre-wrap pl-9 text-sm leading-relaxed">
                        {post.body}
                      </p>
                    )}
                  </article>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} aria-hidden="true" />
        </div>

        <form
          onSubmit={handleSubmit}
          className="shrink-0 border-t border-border bg-card p-3 pb-0 sm:p-4"
        >
          {replyError && (
            <p role="alert" className="mb-2 px-1 text-xs text-destructive">
              {replyError}
            </p>
          )}
          <div className="flex items-center gap-2 sm:gap-3">
            <label className="sr-only" htmlFor="forum-reply">
              Write a reply
            </label>
            <input
              id="forum-reply"
              type="text"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Write a reply..."
              autoComplete="off"
              maxLength={5000}
              className="min-w-0 flex-1 rounded-full border border-border bg-card px-4 py-2.5 text-base text-foreground outline-none transition focus:ring-2 focus:ring-[#166534]/20 sm:py-3 sm:text-sm"
            />
            <button
              type="submit"
              disabled={!draft.trim() || submitting}
              aria-label="Send reply"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#166534] text-white transition-colors hover:bg-[#14532d] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#111b16] dark:hover:bg-[#18291f] sm:h-11 sm:w-11"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
