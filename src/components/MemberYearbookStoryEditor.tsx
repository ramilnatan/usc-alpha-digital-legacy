import { useEffect, useState, type FormEvent } from 'react';
import {
  BookOpenText,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Save,
} from 'lucide-react';
import {
  MEMBER_YEARBOOK_STORY_MAX_LENGTH,
  toMemberYearbookStoryFormValues,
  useMemberYearbookStory,
  type MemberYearbookStoryFormValues,
} from '@/hooks/useMemberYearbookStory';

const EMPTY_STORY: MemberYearbookStoryFormValues = {
  biography: '',
  personal_reflections: '',
  message_to_future_generations: '',
};

function MemberYearbookStoryEditor() {
  const {
    story,
    isLoading,
    loadError,
    isSaving,
    saveError,
    refresh,
    saveStory,
    clearSaveError,
  } = useMemberYearbookStory();

  const [values, setValues] =
    useState<MemberYearbookStoryFormValues>(EMPTY_STORY);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (story) {
      setValues(toMemberYearbookStoryFormValues(story));
    }
  }, [story]);

  const updateField = (
    field: keyof MemberYearbookStoryFormValues,
    value: string,
  ): void => {
    setValues((current) => ({
      ...current,
      [field]: value,
    }));
    setValidationError(null);
    setSuccessMessage(null);
    clearSaveError();
  };

  const handleSubmit = async (
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> => {
    event.preventDefault();
    setValidationError(null);
    setSuccessMessage(null);

    const hasContent = Object.values(values).some(
      (value) => value.trim().length > 0,
    );

    if (!hasContent) {
      setValidationError(
        'Please write something in at least one section before saving your Yearbook story.',
      );
      return;
    }

    const saved = await saveStory(values);

    if (saved) {
      setSuccessMessage(
        'Your Yearbook story has been saved successfully.',
      );
    }
  };

  return (
    <section
      className="member-profile-card member-yearbook-story-card"
      aria-labelledby="member-yearbook-story-title"
    >
      <div className="member-profile-card-heading">
        <span className="member-profile-section-icon">
          <BookOpenText size={19} aria-hidden="true" />
        </span>
        <div>
          <p className="member-profile-card-kicker">In My Own Words</p>
          <h2 id="member-yearbook-story-title">My Yearbook Story</h2>
          <p>
            Share your journey, memories, reflections, and words for the
            generations who will follow.
          </p>
        </div>
      </div>

      {isLoading ? (
        <div className="member-yearbook-story-state" role="status">
          <Loader2
            className="member-profile-spinner"
            size={19}
            aria-hidden="true"
          />
          <span>Loading your Yearbook story...</span>
        </div>
      ) : loadError ? (
        <div className="member-yearbook-story-state">
          <p className="member-profile-inline-error" role="alert">
            {loadError}
          </p>
          <button
            type="button"
            className="member-profile-secondary-button"
            onClick={() => void refresh()}
          >
            <RefreshCw size={15} aria-hidden="true" />
            Try Again
          </button>
        </div>
      ) : story ? (
        <form onSubmit={handleSubmit}>
          <div className="member-yearbook-story-fields">
            <div className="member-yearbook-story-field">
              <label
                className="member-profile-label"
                htmlFor="member-yearbook-biography"
              >
                Biography
              </label>
              <p
                className="member-yearbook-story-guidance"
                id="member-yearbook-biography-help"
              >
                Tell the story of your journey, your roots, the experiences
                that shaped you, your time with USC Alpha, and the path you
                have taken since.
              </p>
              <textarea
                id="member-yearbook-biography"
                className="member-yearbook-story-textarea"
                value={values.biography}
                onChange={(event) =>
                  updateField('biography', event.target.value)
                }
                placeholder="Begin your story here..."
                rows={7}
                maxLength={MEMBER_YEARBOOK_STORY_MAX_LENGTH}
                disabled={isSaving}
                aria-describedby="member-yearbook-biography-help member-yearbook-biography-count"
              />
              <div
                className="member-yearbook-story-field-footer"
                id="member-yearbook-biography-count"
              >
                <span>Share the chapters of your life.</span>
                <span>
                  {values.biography.length.toLocaleString()} /{' '}
                  {MEMBER_YEARBOOK_STORY_MAX_LENGTH.toLocaleString()}
                </span>
              </div>
            </div>

            <div className="member-yearbook-story-field">
              <label
                className="member-profile-label"
                htmlFor="member-yearbook-reflections"
              >
                Personal Reflections
              </label>
              <p
                className="member-yearbook-story-guidance"
                id="member-yearbook-reflections-help"
              >
                What has your USC Alpha experience meant to you? Share the
                friendships, lessons, challenges, and memories you continue
                to carry.
              </p>
              <textarea
                id="member-yearbook-reflections"
                className="member-yearbook-story-textarea"
                value={values.personal_reflections}
                onChange={(event) =>
                  updateField('personal_reflections', event.target.value)
                }
                placeholder="Write your reflections and memories..."
                rows={7}
                maxLength={MEMBER_YEARBOOK_STORY_MAX_LENGTH}
                disabled={isSaving}
                aria-describedby="member-yearbook-reflections-help member-yearbook-reflections-count"
              />
              <div
                className="member-yearbook-story-field-footer"
                id="member-yearbook-reflections-count"
              >
                <span>Preserve the moments that matter.</span>
                <span>
                  {values.personal_reflections.length.toLocaleString()} /{' '}
                  {MEMBER_YEARBOOK_STORY_MAX_LENGTH.toLocaleString()}
                </span>
              </div>
            </div>

            <div className="member-yearbook-story-field">
              <label
                className="member-profile-label"
                htmlFor="member-yearbook-message"
              >
                Message to Future Generations
              </label>
              <p
                className="member-yearbook-story-guidance"
                id="member-yearbook-message-help"
              >
                Leave words of encouragement, wisdom, and guidance for the
                future brothers and sisters of USC Alpha.
              </p>
              <textarea
                id="member-yearbook-message"
                className="member-yearbook-story-textarea"
                value={values.message_to_future_generations}
                onChange={(event) =>
                  updateField(
                    'message_to_future_generations',
                    event.target.value,
                  )
                }
                placeholder="What would you like future generations to remember?"
                rows={7}
                maxLength={MEMBER_YEARBOOK_STORY_MAX_LENGTH}
                disabled={isSaving}
                aria-describedby="member-yearbook-message-help member-yearbook-message-count"
              />
              <div
                className="member-yearbook-story-field-footer"
                id="member-yearbook-message-count"
              >
                <span>Leave something meaningful for the future.</span>
                <span>
                  {values.message_to_future_generations.length.toLocaleString()}{' '}
                  / {MEMBER_YEARBOOK_STORY_MAX_LENGTH.toLocaleString()}
                </span>
              </div>
            </div>
          </div>

          <p className="member-profile-privacy-note">
            Your story will appear in the private USC Alpha Digital Yearbook
            and can be read by active USC Alpha members. You may save one
            section at a time and return later to complete the others.
          </p>

          {(validationError || saveError) && (
            <p className="member-profile-inline-error" role="alert">
              {validationError || saveError}
            </p>
          )}

          {successMessage && (
            <p className="member-profile-success" role="status">
              <CheckCircle2 size={16} aria-hidden="true" />
              {successMessage}
            </p>
          )}

          <div className="member-profile-form-actions">
            <button
              type="submit"
              className="member-profile-save-button"
              disabled={isSaving}
            >
              {isSaving ? (
                <Loader2
                  className="member-profile-spinner"
                  size={16}
                  aria-hidden="true"
                />
              ) : (
                <Save size={16} aria-hidden="true" />
              )}
              {isSaving ? 'Saving your story...' : 'Save My Yearbook Story'}
            </button>
          </div>
        </form>
      ) : (
        <div className="member-yearbook-story-state">
          <p className="member-profile-inline-error" role="alert">
            Your Yearbook story could not be loaded.
          </p>
          <button
            type="button"
            className="member-profile-secondary-button"
            onClick={() => void refresh()}
          >
            <RefreshCw size={15} aria-hidden="true" />
            Try Again
          </button>
        </div>
      )}
    </section>
  );
}

export default MemberYearbookStoryEditor;
