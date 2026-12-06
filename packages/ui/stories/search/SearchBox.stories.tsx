import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { SearchBox } from "../../src/search/SearchBox";

const meta = {
  title: "Search/SearchBox",
  component: SearchBox,
} satisfies Meta<typeof SearchBox>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Interactive: Story = {
  args: { keyword: "", setKeyword: () => undefined, isDebouncing: false },
  render: function SearchStory() {
    const [keyword, setKeyword] = useState("");
    return (
      <div className="w-96">
        <SearchBox keyword={keyword} setKeyword={setKeyword} isDebouncing={keyword.length > 8} />
      </div>
    );
  },
};
