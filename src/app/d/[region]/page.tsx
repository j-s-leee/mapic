import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Center } from "@astryxdesign/core/Center";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DrawLinkMap } from "@/components/draw-link-map";
import { findRegion } from "@/lib/geo/server-map";
import { drawLinkTitle, START_DRAW_PATH } from "@/lib/share/draw-link";

/**
 * 뽑기 결과 링크 페이지. 받은 사람에게 결과를 보여주고 직접 뽑아보게 한다.
 * 지역마다 처음 열릴 때 한 번 만들어 두고 그 뒤로는 저장된 페이지를 보낸다.
 */
export function generateStaticParams() {
  return [];
}

const placeOf = (region: { parentName: string | null; name: string }) =>
  `${region.parentName ?? ""} ${region.name}`.trim();

export async function generateMetadata({
  params,
}: PageProps<"/d/[region]">): Promise<Metadata> {
  const { region } = await findRegion(
    decodeURIComponent((await params).region),
  );
  if (!region) return {};
  const title = drawLinkTitle(placeOf(region));
  const description =
    "mapic 에서 뽑은 다음 여행지예요. 나도 안 가본 곳 중에서 뽑아볼까요?";
  return {
    title: `${title} · mapic`,
    description,
    openGraph: { title, description, siteName: "mapic", locale: "ko_KR" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function DrawLinkPage({
  params,
}: PageProps<"/d/[region]">) {
  const { map, region } = await findRegion(
    decodeURIComponent((await params).region),
  );
  if (!region) notFound();

  return (
    <Center height="100dvh" padding={4}>
      <Card padding={5} elevation="med" width="100%" maxWidth={420}>
        <VStack gap={4}>
          <VStack gap={1}>
            <Text type="label" color="accent">
              mapic · 다음 여행지
            </Text>
            <Text color="secondary">{region.parentName}</Text>
            <Heading level={1}>{region.name}</Heading>
            <Text type="supporting" color="secondary">
              안 가본 곳 중에서 뽑았어요. 다녀와서 내 사진으로 지도를 채워요.
            </Text>
          </VStack>
          <DrawLinkMap map={map} regionId={region.id} />
          <VStack gap={2}>
            <Button
              label="나도 다음 여행지 뽑기"
              variant="primary"
              size="lg"
              width="100%"
              href={START_DRAW_PATH}
            />
            <Button label="mapic 둘러보기" size="lg" width="100%" href="/" />
          </VStack>
        </VStack>
      </Card>
    </Center>
  );
}
